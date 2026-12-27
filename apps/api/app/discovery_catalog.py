#!/usr/bin/env python
"""Build the shared discovery database; never collect game download links.
Steam Store search is paginated, newest releases first. Only a completed traversal
to the rolling date boundary can be published. Local caches make retries cheap.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import html
from html.parser import HTMLParser
import json
import tempfile
import logging
import re
import sqlite3
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import xml.etree.ElementTree as ET

import httpx
from .catalog_artwork import ArtworkResolver, apply_assets, is_adult_only
from .catalog_snapshot import stable_json, steam_assets, write_snapshot
from .catalog_updates import published_packages, publish_updates
from .catalog_metadata import CATALOG_ALLOWED_PRODUCT_TYPES
from .dataset_fill import fill_from_files, fill_game, new_report
from .genre_normalization import canonical_genres, deduce_genres, drop_deduced_genres  # noqa: F401  (re-exported: the tests import them from here)

# Whole games, plus the free demos the app shows only when its Demos filter is on (catalog_cache.rs).
DISCOVERY_PRODUCT_TYPES = CATALOG_ALLOWED_PRODUCT_TYPES | {"demo"}
STEAM_GAMES, STEAM_DEMOS = 998, 10   # Steam Store search categories

REPO_ROOT = Path(__file__).resolve().parents[3]
OUTPUT_DIR = REPO_ROOT / "deploy/catalog-cache"

LOG = logging.getLogger("gameaccess.discovery")
STORE = "https://store.steampowered.com"
COOPTIMUS = "https://api.co-optimus.com/games.php"
CACHE = REPO_ROOT / "apps/api/.cache/discovery"


def release_date(value: str) -> date | None:
    for fmt in ("%b %d, %Y", "%d %b, %Y", "%d %B, %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(value.strip(), fmt).date()
        except ValueError:
            pass
    return None


class SearchParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows = []
        self.row = None
        self.stack = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if tag == "a" and "search_result_row" in classes:
            app_id = attrs.get("data-ds-appid", "")
            # Packages, bundles and ambiguous multi-AppID rows are not games.
            if not app_id.isdigit() or not re.search(r"/app/" + app_id + r"/", attrs.get("href", "")):
                self.row = None
                return
            self.row = {"app_id": int(app_id), "name": "", "release_date": "",
                        "tag_ids": json.loads(attrs.get("data-ds-tagids", "[]")),
                        "platforms": [], "review_count": None, "review_score": None}
            self.stack = []
        if self.row is None:
            return
        if tag not in ("img", "br", "input", "meta", "link"):
            self.stack.append((tag, classes))
        if "platform_img" in classes:
            self.row["platforms"].extend(c for c in classes if c in ("win", "mac", "linux"))
        tooltip = html.unescape(attrs.get("data-tooltip-html", ""))
        review = re.search(r"(\d+)% of the ([\d,]+) user reviews", tooltip)
        if review:
            self.row["review_score"] = int(review.group(1))
            self.row["review_count"] = int(review.group(2).replace(",", ""))

    def handle_data(self, value):
        if self.row is None:
            return
        classes = {c for _, names in self.stack for c in names}
        if "title" in classes:
            self.row["name"] += value
        if "search_released" in classes:
            self.row["release_date"] += value

    def handle_endtag(self, tag):
        if self.row is None:
            return
        if tag == "a":
            self.row["name"] = self.row["name"].strip()
            self.row["release_date"] = self.row["release_date"].strip()
            self.rows.append(self.row)
            self.row = None
        elif any(entry[0] == tag for entry in self.stack):
            while self.stack:
                entry = self.stack.pop()
                if entry[0] == tag:
                    break


def parse_search(payload: dict) -> list[dict]:
    if payload.get("success") != 1 or not isinstance(payload.get("results_html"), str):
        raise ValueError("Steam search returned an invalid page")
    parser = SearchParser()
    parser.feed(payload["results_html"])
    return parser.rows


class Remote:
    def __init__(self, client, cache_dir: Path, delay: float):
        self.client, self.cache_dir, self.delay = client, cache_dir, delay
        cache_dir.mkdir(parents=True, exist_ok=True)
        self.last_request = 0.0

    def get(self, url: str, params: dict | None = None, ttl: int = 3600, as_json: bool = True):
        key = hashlib.sha256(stable_json([url, params]).encode()).hexdigest()
        path = self.cache_dir / (key + ".json")
        if path.exists() and time.time() - path.stat().st_mtime < ttl:
            return json.loads(path.read_text(encoding="utf-8"))
        for attempt in range(4):
            time.sleep(max(0, self.delay - (time.monotonic() - self.last_request)))
            self.last_request = time.monotonic()
            response = self.client.get(url, params=params)
            if response.status_code in (429, 500, 502, 503, 504):
                time.sleep(min(60, 5 * 2 ** attempt))
                continue
            response.raise_for_status()
            result = response.json() if as_json else response.text
            # No error response is cached or allowed into a published snapshot.
            next_path = path.with_suffix(".next")
            next_path.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
            next_path.replace(path)
            return result
        raise RuntimeError("Metadata service remained unavailable after backoff")


def discover(remote, cutoff: date, today: date, *, popular_limit: int = 5000,
             important_since: date | None = None, important_min_reviews: int = 100):
    """Recent releases, the top of Steam's review ranking, and every important game since a date.

    Steam's review ranking groups games by score, not by how many reviews they have, so its
    first pages miss well-known games with an average score. With `important_since`, the whole
    ranking is read and any game released since then with enough reviews is kept too.
    """
    rows = {}
    report = {"released_since": cutoff.isoformat(), "through": today.isoformat(),
              "recent_complete": False, "recent_count": 0, "popular_limit": popular_limit,
              "source": STORE + "/search/?sort_by=Released_DESC&category1=998&ignore_preferences=1"}
    if important_since:
        report.update({"important_since": important_since.isoformat(),
                       "important_min_reviews": important_min_reviews, "important_count": 0})
    for sort, limit in (("Released_DESC", None), ("Reviews_DESC", None if important_since else popular_limit)):
        start = 0
        recent_ids = set()
        while limit is None or start < limit:
            page = remote.get(STORE + "/search/results/", {
                "query": "", "start": start, "count": 100,
                "sort_by": sort, "category1": 998, "ignore_preferences": 1,
                "infinite": 1, "l": "english", "cc": "us", "supportedlang": "",
            })
            parsed = parse_search(page)
            total = int(page.get("total_count", 0))
            # Empty/unparseable intermediate pages mean incomplete coverage.
            if not parsed and start < total:
                raise ValueError(f"Steam returned no game rows at offset {start}")
            boundary = False
            for row in parsed:
                released = release_date(row["release_date"])
                if sort == "Released_DESC":
                    if released and released < cutoff:
                        boundary = True
                        continue
                    if released and cutoff <= released <= today:
                        rows[row["app_id"]] = row
                        recent_ids.add(row["app_id"])
                elif not released or released <= today:
                    if start < popular_limit:
                        rows.setdefault(row["app_id"], row)
                    elif (released and important_since and released >= important_since
                          and (row["review_count"] or 0) >= important_min_reviews and row["app_id"] not in rows):
                        rows[row["app_id"]] = row
                        report["important_count"] += 1
            start += 100
            LOG.info("Steam %s offset=%s total=%s collected=%s", sort, start, total, len(rows))
            if boundary or start >= total:
                if sort == "Released_DESC":
                    report["recent_complete"] = True
                    report["recent_count"] = len(recent_ids)
                break
            if start >= 200000:
                raise ValueError("Steam traversal exceeded the safety limit; refusing incomplete publication")
        if sort == "Released_DESC" and not report["recent_complete"]:
            raise ValueError("Recent-release discovery was incomplete")
    return list(rows.values()), report


def discover_demos(remote, today: date, limit: int) -> tuple[list[dict], dict]:
    """The most relevant demos on Steam, up to a limit, each marked as a demo.

    Steam has tens of thousands of demos and its newest ones are mostly unknown games, so the
    search's own relevance order is read: it puts first the demos people actually play.
    """
    rows: dict[int, dict] = {}
    start = 0
    while start < limit:
        page = remote.get(STORE + "/search/results/", {
            "query": "", "start": start, "count": 100, "category1": STEAM_DEMOS, "ignore_preferences": 1,
            "infinite": 1, "l": "english", "cc": "us", "supportedlang": "",
        })
        parsed = parse_search(page)
        total = int(page.get("total_count", 0))
        if not parsed and start < total:
            raise ValueError(f"Steam returned no demo rows at offset {start}")
        for row in parsed:
            released = release_date(row["release_date"])
            if len(rows) < limit and (not released or released <= today):
                rows.setdefault(row["app_id"], {**row, "product_type": "demo"})
        start += 100
        LOG.info("Steam demos offset=%s total=%s collected=%s", start, total, len(rows))
        if start >= total:
            break
    return list(rows.values()), {"demo_limit": limit, "demo_count": len(rows),
                                 "demo_source": STORE + f"/search/?category1={STEAM_DEMOS}&ignore_preferences=1"}


def load_seed(directory: Path):
    manifest = json.loads((directory / "catalog-manifest.json").read_text(encoding="utf-8"))
    compressed = (directory / f"catalog-cache-{manifest['revision']}.sqlite.gz").read_bytes()
    if hashlib.sha256(compressed).hexdigest() != manifest["sha256"]:
        raise ValueError("Seed catalog hash mismatch")
    db = sqlite3.connect(":memory:")
    db.deserialize(gzip.decompress(compressed))
    games = {json.loads(payload)["app_id"]: json.loads(payload)
             for (payload,) in db.execute("SELECT payload FROM catalog_game") if json.loads(payload).get("app_id")}
    details = {(int(gid), lang, country): payload for gid, lang, country, payload in
               db.execute("SELECT game_id,language,country,payload FROM game_detail")}
    db.close()
    return games, details


def merge_search(games: dict, rows: list[dict], tag_names: dict):
    next_id = max((g["id"] for g in games.values()), default=0) + 1
    for row in rows:
        app_id = row["app_id"]
        game = games.get(app_id)
        if game is None:
            game = {"id": next_id, "app_id": app_id, "slug": f"steam-{app_id}",
                    "credit_cost_per_hour": 0, "copies_total": 0, "copies_available": 0,
                    "genres": [], "categories": [], "tags": [], "developers": [], "publishers": [],
                    "short_description": "", **steam_assets(app_id)}
            next_id += 1
            games[app_id] = game
        game["name"] = row["name"]
        if row.get("product_type"):
            game["product_type"] = row["product_type"]
        released = release_date(row["release_date"])
        if released:
            game["release_date"] = released.isoformat()
        for field, value in (("steam_review_score", row["review_score"]), ("steam_review_count", row["review_count"])):
            if value is not None:
                game[field] = value
        tags = [tag_names[int(tag)] for tag in row["tag_ids"] if int(tag) in tag_names]
        game["tags"] = sorted(set(game.get("tags", [])) | set(tags))
        game["steam_tag_ids"] = row["tag_ids"]
        game["tag_sources"] = {**game.get("tag_sources", {}), "steam-store": tags}
        game["metadata_sources"] = sorted(set(game.get("metadata_sources", [])) | {"steam-store"})
        game["metadata_state"] = game.get("metadata_state") or "discovered"
        game["platforms"] = row["platforms"]
        # Positive community tags are useful hints; missing tags aren't false.
        positive = {"Singleplayer": "single_player", "Multiplayer": "multiplayer",
                    "Co-op": "coop", "Online Co-Op": "online_coop",
                    "Local Co-Op": "local_coop", "Split Screen": "shared_split_screen",
                    "Massively Multiplayer": "mmo", "PvP": "pvp"}
        for tag, field in positive.items():
            if tag in tags and game.get(field) is None:
                game[field] = True


def merge_server_games(games: dict, db_path: Path) -> tuple[int, int]:
    """Add the server's real games that the seed or Steam search missed.

    Returns (games added, fields filled). For games the catalog already has, a field
    the catalog lacks (cover, descriptors, platforms...) is copied from the server;
    a value the catalog already has is never replaced.

    The server database is the most complete source we own. Only whole games with a
    resolved name are added (and demos, marked as such; no DLC, soundtracks or "Steam 1234" placeholders),
    and anything already in the catalog is left untouched, so this only ever adds.
    """
    if not db_path.exists():
        return 0, 0
    db = sqlite3.connect(f"file:{db_path.as_posix()}?mode=ro", uri=True)
    try:
        types = sorted(DISCOVERY_PRODUCT_TYPES)
        rows = db.execute(
            "SELECT g.id, g.app_id, g.name, g.slug, m.short_description, m.developers_json, m.publishers_json, "
            "m.recommendation_count, m.metacritic_score, m.release_date, m.steam_review_score, m.steam_review_count, "
            "m.single_player, m.multiplayer, m.coop, m.online_coop, m.local_coop, m.shared_split_screen, m.mmo, m.pvp, "
            "m.header_image, m.capsule_image, m.hero_image, m.content_descriptor_ids_json, m.steam_url, "
            "m.windows, m.mac, m.linux, lower(coalesce(m.product_type, '')) "
            "FROM game g JOIN game_metadata m ON m.game_id = g.id "
            "WHERE g.active = 1 AND g.app_id IS NOT NULL "
            f"AND lower(coalesce(m.product_type, '')) IN ({', '.join('?' * len(types))}) "
            "AND lower(trim(coalesce(g.name, ''))) <> ('steam ' || CAST(g.app_id AS TEXT))",
            types,
        ).fetchall()
        missing = [row for row in rows if int(row[1]) not in games]
        present = [row for row in rows if int(row[1]) in games]
        names = {}
        for table, field in (("game_genre", "genres"), ("game_category", "categories"), ("game_tag", "tags")):
            for game_id, name in db.execute(f"SELECT game_id, name FROM {table}"):
                names.setdefault(int(game_id), {}).setdefault(field, []).append(str(name))
    finally:
        db.close()

    def listed(value):
        try:
            parsed = json.loads(value or "[]")
        except (TypeError, ValueError):
            return []
        return parsed if isinstance(parsed, list) else []

    def extras(row) -> dict:
        found = {}
        for key, value in zip(("header_image", "capsule_image", "hero_image"), row[20:23]):
            if value:
                found[key] = value
        # An empty list on the server means "not checked yet", so only real descriptors are copied.
        ids = sorted(int(x) for x in listed(row[23]) if str(x).isdigit())
        if ids:
            found["content_descriptorids"] = ids
            found["adult_only"] = is_adult_only(ids)
        if row[24]:
            found["steam_url"] = row[24]
        platforms = [name for name, value in zip(("win", "mac", "linux"), row[25:28]) if value]
        if platforms:
            found["platforms"] = platforms
        # Steam's own genres, when the server already asked for them: a game the search found has none yet.
        genres = names.get(int(row[0]), {}).get("genres")
        if genres:
            found["genres"] = sorted(set(genres))
        return found

    filled = 0
    for row in present:
        game = games[int(row[1])]
        for key, value in extras(row).items():
            lacking = game.get(key) in (None, "", [])
            if lacking:
                game[key] = value
                filled += 1
    next_id = max((g["id"] for g in games.values()), default=0) + 1
    flags = ("single_player", "multiplayer", "coop", "online_coop", "local_coop", "shared_split_screen", "mmo", "pvp")
    for row in missing:
        app_id = int(row[1])
        game = {"id": next_id, "app_id": app_id, "name": row[2], "slug": row[3] or f"steam-{app_id}",
                "credit_cost_per_hour": 0, "copies_total": 0, "copies_available": 0,
                "genres": [], "categories": [], "tags": [], "developers": listed(row[5]),
                "publishers": listed(row[6]), "short_description": row[4] or "",
                "metadata_state": "server", **steam_assets(app_id)}
        next_id += 1
        for key, value in (("recommendation_count", row[7]), ("metacritic_score", row[8]),
                           ("release_date", row[9]), ("steam_review_score", row[10]),
                           ("steam_review_count", row[11])):
            if value is not None:
                game[key] = value
        for key, value in zip(flags, row[12:20]):
            if value is not None:
                game[key] = bool(value)
        game.update(extras(row))
        if row[28] == "demo":
            game["product_type"] = "demo"
        for field, values in names.get(int(row[0]), {}).items():
            game[field] = sorted(set(values))
        games[app_id] = game
    return len(missing), filled


def apply_dataset(games: dict, path: Path | None, report: dict) -> None:
    """Genres, short descriptions and player categories from the Steam Games Dataset, for the games that lack them.

    A missing or unreadable file never stops the refresh: what was filled before the failure stays, and the rest is
    asked from Steam or deduced from tags below.
    """
    if path is None or not path.is_file():
        report["dataset"] = "not used"
        return
    try:
        report["dataset"] = fill_from_files(games, [path])
    except (OSError, ValueError) as error:
        LOG.warning("The dataset could not be read to the end (%s); continuing with what it gave", error)
        report["dataset"] = "partial"
        return
    LOG.info("Dataset %s: %s", path.name, report["dataset"])


DETAILS_RECHECK_DAYS = 30


def fill_from_steam_details(remote, games: dict, limit: int, today: date) -> dict:
    """Ask Steam's `appdetails` (one game per request) for the games the dataset did not fill, the most reviewed first.

    A game asked once is not asked again for DETAILS_RECHECK_DAYS, whatever Steam answered (a game Steam no longer
    sells has no details), so each day goes to new games and not to the same ones. A refusal or an error from Steam
    ends the step: what was filled stays and the next day continues.
    """
    report = {"asked": 0, **new_report()}
    if limit <= 0:
        return report
    recheck = (today - timedelta(days=DETAILS_RECHECK_DAYS)).isoformat()
    candidates = sorted(
        (game for game in games.values()
         if game.get("app_id") and (not game.get("genres") or game.get("genre_source") == "tags")
         and (game.get("details_checked") or "") < recheck),
        key=lambda game: -(game.get("steam_review_count") or 0))
    failures = 0
    for game in candidates[:limit]:
        try:
            answer = remote.get(STORE + "/api/appdetails", {"appids": game["app_id"], "l": "english", "cc": "us"}, ttl=7 * 86400)
        except Exception as error:  # noqa: BLE001 - Steam refused or was unreachable: stop and continue tomorrow
            failures += 1
            LOG.warning("appdetails for %s failed: %s", game["app_id"], error)
            if failures >= 3:
                break
            continue
        report["asked"] += 1
        game["details_checked"] = today.isoformat()
        entry = answer.get(str(game["app_id"])) if isinstance(answer, dict) else None
        data = entry.get("data") if isinstance(entry, dict) and entry.get("success") else None
        if not isinstance(data, dict):
            continue
        names = lambda key: [item.get("description") for item in data.get(key) or [] if isinstance(item, dict)]  # noqa: E731
        report["matched"] += 1
        fill_game(game, {"genres": names("genres"), "short_description": data.get("short_description"), "categories": names("categories")}, report)
    return report


def cooptimus_features(raw: str, app_id: int) -> dict | None:
    """Accept XML with an exact Steam ID; never join by a fuzzy game name."""
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        return None
    for element in root.iter("game"):
        fields = {child.tag.casefold(): (child.text or "").strip() for child in element}
        steam = fields.get("steam") or fields.get("steamid") or fields.get("steam_id")
        if steam != str(app_id):
            continue
        result = {}
        for source, target in (("local", "local_players_max"), ("online", "online_players_max")):
            value = fields.get(source, "")
            if value.isdigit() and 0 <= int(value) <= 256:
                result[target] = int(value)
        if result:
            return result
    return None


def enrich_cooptimus(remote, games: dict, limit: int):
    report = {"processed": 0, "matched": 0, "state": "not-requested"}
    candidates = [g for g in games.values() if g.get("coop") and not g.get("players_source")]
    for game in sorted(candidates, key=lambda g: g.get("steam_review_count") or 0, reverse=True)[:limit]:
        try:
            raw = remote.get(COOPTIMUS, {"search": "true", "steam": game["app_id"]},
                             ttl=30 * 86400, as_json=False)
        except httpx.HTTPStatusError as exc:
            report["state"] = f"http-{exc.response.status_code}"
            LOG.warning("Co-Optimus unavailable: HTTP %s; preserving existing metadata", exc.response.status_code)
            break
        report["processed"] += 1
        features = cooptimus_features(raw, game["app_id"])
        if features:
            apply_enrichment(game, {"source": "co-optimus", "source_url": COOPTIMUS, **features})
            report["matched"] += 1
            report["state"] = "ok"
        else:
            report["state"] = "no-verified-match"
    return report


def apply_enrichment(game: dict, row: dict):
    source = row.get("source")
    if source not in ("co-optimus", "pcgamingwiki", "steamspy"):
        raise ValueError("Unsupported enrichment source")
    tags = [str(tag).strip() for tag in row.get("tags", []) if str(tag).strip()]
    game["tags"] = sorted(set(game.get("tags", [])) | set(tags))
    game["tag_sources"] = {**game.get("tag_sources", {}), source: tags}
    game["metadata_sources"] = sorted(set(game.get("metadata_sources", [])) | {source})
    for field in ("min_players", "max_players", "local_players_max", "online_players_max"):
        value = row.get(field)
        if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 256:
            game[field] = value
            game["players_source"] = source
    local, online = row.get("local_players_max"), row.get("online_players_max")
    if isinstance(local, int) and local > 1:
        game["local_coop"] = game["coop"] = True
        tags.append(f"Couch co-op: {local} players")
    if isinstance(online, int) and online > 1:
        game["online_coop"] = game["coop"] = True
        tags.append(f"Online co-op: {online} players")
    game["tags"] = sorted(set(game["tags"]) | set(tags))
    game["tag_sources"][source] = tags
    if row.get("source_url"):
        game["metadata_urls"] = {**game.get("metadata_urls", {}), source: row["source_url"]}


def refresh(args):
    games, details = load_seed(args.seed_dir)
    drop_deduced_genres(games)
    today = date.fromisoformat(args.as_of) if args.as_of else datetime.now(timezone.utc).date()
    report = {"released_since": (today - timedelta(days=args.days)).isoformat(), "through": today.isoformat(),
              "popular_limit": args.popular_limit, "steam": "skipped" if args.no_steam else "queried"}
    if args.no_steam:
        # Republish the previous catalog plus the server's games, without asking Steam anything.
        previous = Path(args.seed_dir / "discovery-coverage.json")
        if previous.exists():
            report = {**json.loads(previous.read_text(encoding="utf-8")), **report}
        report.setdefault("recent_count", 0)
        apply_dataset(games, getattr(args, "dataset", None), report)
    else:
        with httpx.Client(timeout=40, follow_redirects=True, headers={
            "User-Agent": "GameAccess/1.0 discovery catalog (metadata only)",
        }) as client:
            remote = Remote(client, args.cache_dir, args.delay)
            names = {int(t["tagid"]): t["name"] for t in remote.get(STORE + "/tagdata/populartags/english", ttl=86400)}
            years = args.important_years
            important_since = today - timedelta(days=365 * years + years // 4) if years else None
            rows, report = discover(remote, today - timedelta(days=args.days), today, popular_limit=args.popular_limit,
                                    important_since=important_since, important_min_reviews=args.important_min_reviews)
            merge_search(games, rows, names)
            if getattr(args, "demo_limit", 0):
                demos, demo_report = discover_demos(remote, today, args.demo_limit)
                merge_search(games, demos, names)
                report.update(demo_report)
            # The dataset first (it is free), then Steam's own details for what it did not cover.
            apply_dataset(games, getattr(args, "dataset", None), report)
            report["steam_details"] = fill_from_steam_details(remote, games, getattr(args, "details_limit", 0), today)
            LOG.info("Steam details: %s", report["steam_details"])
            report["cooptimus"] = enrich_cooptimus(remote, games, args.cooptimus_limit)
            # Resolve real artwork and official age ratings once here, so no client
            # ever guesses a cover URL or decides adult content from user tags.
            if getattr(args, "resolve_artwork", True):
                resolver = ArtworkResolver(remote.client, args.cache_dir / "artwork", delay=args.delay)
                asset_report = apply_assets(games, resolver.resolve(sorted(games)), names)
                asset_report["requests"] = resolver.requests
                asset_report["cache_hits"] = resolver.cache_hits
                report["artwork"] = asset_report
                LOG.info("Assets resolved: %s", " ".join(f"{key}={value}" for key, value in asset_report.items()))
    # The server's own data is added last and only fills gaps, so Steam's fresh values win.
    report["server_games_added"], report["server_fields_filled"] = merge_server_games(games, args.server_db)
    LOG.info("Server database: added %s games, filled %s fields",
             report["server_games_added"], report["server_fields_filled"])
    # Last, so Steam's own genres (from the server) win over the tags.
    report["genres_deduced_from_tags"] = deduce_genres(games)
    LOG.info("Genres deduced from tags for %s games without Steam's list", report["genres_deduced_from_tags"])
    if args.enrichment_file:
        for row in json.loads(args.enrichment_file.read_text(encoding="utf-8")):
            # Exact canonical Steam identity, never title similarity.
            game = games.get(row.get("app_id"))
            if game:
                apply_enrichment(game, row)
    report["updated_at"] = datetime.now(timezone.utc).isoformat()
    report["tagged_count"] = sum(bool(g.get("tags")) for g in games.values())
    catalog = [(g["id"], app_id, stable_json(g)) for app_id, g in sorted(games.items())]
    result = write_snapshot(catalog, details, args.output_dir, args.github_ref, report)
    if getattr(args, "publish_updates", False):
        # Batches from the last revisions, so clients download the small change from GitHub, not from the server.
        revision = json.loads(result[1].read_text(encoding="utf-8"))["revision"]
        with tempfile.TemporaryDirectory(prefix="ga-catalog-history-") as history:
            publish_updates(args.output_dir, published_packages(args.output_dir, Path(history), revision), args.github_ref)
    # Keep only the manifest's snapshot so installers do not carry every revision.
    if not getattr(args, "keep_old", False):
        for old in args.output_dir.glob("catalog-cache-*.sqlite.gz"):
            if old != result[0]:
                old.unlink()
    (args.output_dir / "discovery-coverage.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    LOG.info("Published discovery catalog: games=%s tagged=%s recent=%s", len(games), report["tagged_count"], report["recent_count"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed-dir", type=Path, default=OUTPUT_DIR)
    parser.add_argument("--output-dir", type=Path, default=OUTPUT_DIR)
    parser.add_argument("--cache-dir", type=Path, default=CACHE)
    parser.add_argument("--github-ref", default="dev")
    parser.add_argument("--server-db", type=Path, default=REPO_ROOT / "apps/api/gameaccess.db",
                        help="Server database whose real games are added when the catalog lacks them.")
    parser.add_argument("--no-steam", action="store_true",
                        help="Do not query Steam: republish the previous catalog plus the server's games.")
    parser.add_argument("--dataset", type=Path,
                        help="The Steam Games Dataset (games.json): fills missing genres, short descriptions and player categories.")
    parser.add_argument("--details-limit", type=int, default=600,
                        help="Games asked from Steam's appdetails per run, for what the dataset did not fill (0 turns it off).")
    parser.add_argument("--days", type=int, default=365)
    parser.add_argument("--as-of")
    parser.add_argument("--popular-limit", type=int, default=5000)
    parser.add_argument("--important-years", type=int, default=10,
                        help="Also keep games released in the last N years with enough reviews (0 turns it off).")
    parser.add_argument("--important-min-reviews", type=int, default=100)
    parser.add_argument("--demo-limit", type=int, default=2000,
                        help="Also keep Steam's most relevant demos, up to this many (0 turns it off).")
    parser.add_argument("--cooptimus-limit", type=int, default=0)
    parser.add_argument("--enrichment-file", type=Path)
    parser.add_argument("--delay", type=float, default=1.1)
    parser.add_argument("--publish-updates", action="store_true",
                        help="Also publish update batches from the last revisions (read from git history).")
    parser.add_argument(
        "--resolve-artwork",
        dest="resolve_artwork",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Resolve real Steam asset URLs so clients never guess a cover path.",
    )
    args = parser.parse_args()
    if args.days < 365 or args.delay < 1:
        parser.error("Discovery must cover at least 365 days with a polite request delay >= 1 second")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    refresh(args)


if __name__ == "__main__":
    main()
