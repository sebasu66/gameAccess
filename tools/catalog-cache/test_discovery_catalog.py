import gzip
import json
import sqlite3
from datetime import date
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text

from build_catalog_snapshot import build_snapshot
from app.catalog_snapshot import write_snapshot
from datetime import date as _date
from app.discovery_catalog import apply_dataset, apply_enrichment, cooptimus_features, deduce_genres, discover, discover_demos, drop_deduced_genres, fill_from_steam_details, merge_search, merge_server_games, parse_search


def page(app_id, released, name="A &amp; B"):
    return {"success": 1, "total_count": 250, "results_html": f"""
    <a class="search_result_row" data-ds-appid="{app_id}" data-ds-tagids="[19,1685]" href="https://store.steampowered.com/app/{app_id}/">
      <span class="title">{name}</span><div class="search_released">{released}</div>
      <span data-tooltip-html="Very Positive&lt;br&gt;95% of the 1,234 user reviews for this game are positive."></span>
    </a>"""}


def test_search_identity_review_and_tags():
    row = parse_search(page(10, "Oct 10, 2026"))[0]
    assert row["app_id"] == 10
    assert row["name"] == "A & B"
    assert row["review_count"] == 1234
    assert row["review_score"] == 95
    games = {}
    merge_search(games, [row], {19: "Action", 1685: "Co-op"})
    assert games[10]["coop"] is True
    assert games[10]["tag_sources"]["steam-store"] == ["Action", "Co-op"]
    assert "local_coop" not in games[10]  # Unknown does not become false.
    assert "downloadSource" not in games[10]


def test_traversal_includes_boundary_and_stops_before_older_games():
    class Remote:
        def get(self, url, params):
            return {0: page(10, "Oct 10, 2026"), 100: page(11, "Oct 10, 2025"),
                    200: page(12, "Oct 9, 2025")}[params["start"]]
    rows, report = discover(Remote(), date(2025,10,10), date(2026,10,10), popular_limit=0)
    assert {row["app_id"] for row in rows} == {10,11}
    assert report["recent_complete"] is True
    assert report["recent_count"] == 2


def test_whole_review_ranking_keeps_important_games_since_a_date():
    class Remote:
        def get(self, url, params):
            if params["sort_by"] == "Released_DESC":
                return page(10, "Oct 10, 2026")
            # Past the popular limit, only games released since the date with enough reviews stay.
            return {0: page(20, "Oct 10, 2010"), 100: page(21, "Oct 10, 2020"),
                    200: page(22, "Oct 10, 2012")}[params["start"]]
    args = (Remote(), date(2025,10,10), date(2026,10,10))
    rows, report = discover(*args, popular_limit=100, important_since=date(2016,10,10), important_min_reviews=1000)
    assert {row["app_id"] for row in rows} == {10, 20, 21}
    assert report["important_count"] == 1
    rows, report = discover(*args, popular_limit=100, important_since=date(2016,10,10), important_min_reviews=5000)
    assert {row["app_id"] for row in rows} == {10, 20}
    assert report["important_count"] == 0


def test_demos_are_read_in_relevance_order_up_to_a_limit_and_marked():
    asked = []
    class Remote:
        def get(self, url, params):
            asked.append(params)
            return {0: page(30, "Oct 10, 2026", "Hollow Demo"), 100: page(31, "Oct 10, 2025"),
                    200: page(32, "Oct 10, 2024")}[params["start"]]
    rows, report = discover_demos(Remote(), date(2026,10,10), 200)
    assert [row["app_id"] for row in rows] == [30, 31]
    assert all(row["product_type"] == "demo" for row in rows)
    assert all(p["category1"] == 10 and "sort_by" not in p for p in asked) and len(asked) == 2
    assert report["demo_count"] == 2
    games = {}
    merge_search(games, rows, {})
    assert games[30]["product_type"] == "demo" and games[30]["name"] == "Hollow Demo"
    merge_search(games, [parse_search(page(40, "Oct 10, 2026"))[0]], {})
    assert "product_type" not in games[40]  # a whole game's record stays as it was


def test_incomplete_page_is_not_published():
    class Remote:
        def get(self, url, params):
            return page(10, "Oct 10, 2026") if params["start"] == 0 else {"success":1,"total_count":250,"results_html":""}
    with pytest.raises(ValueError, match="no game rows"):
        discover(Remote(), date(2025,10,10), date(2026,10,10), popular_limit=0)


def test_cooptimus_requires_exact_steam_identity():
    xml = "<games><game><steam>10</steam><local>4</local><online>8</online></game></games>"
    assert cooptimus_features(xml, 11) is None
    assert cooptimus_features("<html>Blocked</html>", 10) is None
    features = cooptimus_features(xml, 10)
    game = {"tags":["Action"]}
    apply_enrichment(game, {"source":"co-optimus", **features})
    assert game["local_players_max"] == 4
    assert game["online_coop"] is True
    assert "Couch co-op: 4 players" in game["tags"]
    assert game["players_source"] == "co-optimus"


def test_snapshot_is_reproducible_and_preserves_details(tmp_path):
    games = [(7,10,json.dumps({"id":7,"app_id":10,"name":"Fixture","tags":["Puzzle"]}))]
    details = {(7,"english","us"): json.dumps({"steam":{"name":"Fixture"}})}
    artifact, manifest_path = write_snapshot(games, details, tmp_path, "fixture")
    first = artifact.read_bytes()
    write_snapshot(games, details, tmp_path, "fixture")
    assert artifact.read_bytes() == first
    manifest = json.loads(manifest_path.read_text())
    assert manifest["generated_at"]
    db = sqlite3.connect(":memory:"); db.deserialize(gzip.decompress(first))
    assert db.execute("select count(*) from game_detail").fetchone()[0] == 1


def test_database_export_needs_no_provider_accounts(tmp_path):
    # Mirror the real schema while deliberately omitting accountgame altogether.
    from app.main import Game
    from app.catalog_metadata import ensure_catalog_schema, seed_known_games, upsert_steam_metadata
    engine = create_engine(f"sqlite:///{tmp_path / 'source.db'}")
    Game.__table__.create(engine)
    ensure_catalog_schema(engine)
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO game (id,app_id,name,slug,active,credit_cost_per_hour) VALUES (7,10,'Fixture','fixture',1,0)"))
    seed_known_games(engine)
    upsert_steam_metadata(engine, 7, {"app_id":10,"type":"game","name":"Fixture","genres":["Action"],"categories":["Single-player"]})
    artifact, manifest = build_snapshot(str(engine.url), tmp_path / "out", "fixture")
    assert json.loads(manifest.read_text())["catalog_count"] == 1


def test_a_game_the_search_found_gets_its_genres_from_its_tags_until_steams_arrive():
    games = {310560: {"id": 825, "app_id": 310560, "name": "DiRT Rally", "genres": [], "tags": ["Racing", "Simulation", "Puzzle"]},
             1: {"id": 1, "app_id": 1, "name": "Real", "genres": ["Action"], "tags": ["Racing"]},
             2: {"id": 2, "app_id": 2, "name": "No tags", "genres": [], "tags": []}}
    assert deduce_genres(games) == 1
    assert games[310560]["genres"] == ["Racing", "Simulation"] and games[310560]["genre_source"] == "tags"
    assert games[1]["genres"] == ["Action"] and "genre_source" not in games[1]
    assert games[2]["genres"] == []
    # The next run starts without the deduced ones, so Steam's list can take their place.
    assert drop_deduced_genres(games) == 1
    assert games[310560]["genres"] == [] and "genre_source" not in games[310560] and games[1]["genres"] == ["Action"]


def test_the_servers_genres_also_fill_a_game_the_catalog_already_has(tmp_path):
    path = tmp_path / "server.db"
    db = sqlite3.connect(path)
    db.executescript("""
        CREATE TABLE game(id INTEGER PRIMARY KEY, app_id INTEGER, name TEXT, slug TEXT, active INTEGER);
        CREATE TABLE game_metadata(game_id INTEGER, short_description TEXT, developers_json TEXT, publishers_json TEXT, recommendation_count INTEGER,
            metacritic_score INTEGER, release_date TEXT, steam_review_score INTEGER, steam_review_count INTEGER, single_player INTEGER, multiplayer INTEGER,
            coop INTEGER, online_coop INTEGER, local_coop INTEGER, shared_split_screen INTEGER, mmo INTEGER, pvp INTEGER, header_image TEXT,
            capsule_image TEXT, hero_image TEXT, content_descriptor_ids_json TEXT, steam_url TEXT, windows INTEGER, mac INTEGER, linux INTEGER, product_type TEXT);
        CREATE TABLE game_genre(game_id INTEGER, name TEXT); CREATE TABLE game_category(game_id INTEGER, name TEXT); CREATE TABLE game_tag(game_id INTEGER, name TEXT);
        INSERT INTO game VALUES (7, 310560, 'DiRT Rally', 'dirt-rally', 1);
        INSERT INTO game_metadata(game_id, product_type) VALUES (7, 'game');
        INSERT INTO game_genre VALUES (7, 'Racing'), (7, 'Simulation');
    """)
    db.commit(); db.close()
    games = {310560: {"id": 825, "app_id": 310560, "name": "DiRT Rally", "genres": []}}
    merge_server_games(games, path)
    assert games[310560]["genres"] == ["Racing", "Simulation"]
    games = {310560: {"id": 825, "app_id": 310560, "name": "DiRT Rally", "genres": ["Sports"]}}
    merge_server_games(games, path)
    assert games[310560]["genres"] == ["Sports"]


class FakeRemote:
    def __init__(self, answers):
        self.answers, self.asked = answers, []

    def get(self, url, params=None, ttl=3600, as_json=True):
        self.asked.append(params["appids"])
        answer = self.answers[str(params["appids"])]
        if isinstance(answer, Exception):
            raise answer
        return answer


def test_steam_details_go_to_the_most_reviewed_games_without_genres_within_the_cap_and_are_not_asked_twice():
    today = _date(2026, 12, 6)
    details = {"10": {"success": True, "data": {"genres": [{"description": "Racing"}, {"description": "Simuladores"}], "short_description": "Rally", "categories": [{"description": "Single-player"}, {"description": "Steam Cloud"}]}}}
    games = {10: {"app_id": 10, "genres": [], "steam_review_count": 900},
             11: {"app_id": 11, "genres": [], "steam_review_count": 5},
             12: {"app_id": 12, "genres": ["Action"], "steam_review_count": 5000},
             13: {"app_id": 13, "genres": [], "steam_review_count": 100, "details_checked": "2026-12-01"},
             14: {"app_id": 14, "genres": ["Racing"], "genre_source": "tags", "steam_review_count": 500}}
    remote = FakeRemote({"10": {"10": details["10"]}, "14": {"14": {"success": False}}, "11": {"11": {"success": False}}})
    report = fill_from_steam_details(remote, games, 2, today)
    assert remote.asked == [10, 14]
    assert games[10]["genres"] == ["Racing", "Simulation"] and games[10]["short_description"] == "Rally" and games[10]["categories"] == ["Single-player"]
    assert games[10]["details_checked"] == "2026-12-06" and games[14]["details_checked"] == "2026-12-06"
    assert games[14]["genre_source"] == "tags"        # Steam had nothing: the deduced genres stay
    assert "details_checked" not in games[11] and games[13]["details_checked"] == "2026-12-01"
    assert report["asked"] == 2 and report["genres"] == 1
    assert fill_from_steam_details(FakeRemote({}), games, 0, today)["asked"] == 0


def test_a_refusal_from_steam_ends_the_step_without_losing_what_was_filled():
    games = {n: {"app_id": n, "genres": [], "steam_review_count": 100 - n} for n in range(1, 8)}
    remote = FakeRemote({"1": {"1": {"success": True, "data": {"genres": [{"description": "Action"}]}}}, **{str(n): RuntimeError("429") for n in range(2, 8)}})
    report = fill_from_steam_details(remote, games, 7, _date(2026, 12, 6))
    assert games[1]["genres"] == ["Action"]
    assert len(remote.asked) == 4 and report["asked"] == 1     # one answer, then three failures end it


def test_a_missing_or_broken_dataset_never_stops_the_refresh(tmp_path):
    games = {1: {"app_id": 1, "genres": []}}
    report: dict = {}
    apply_dataset(games, None, report)
    assert report["dataset"] == "not used"
    broken = tmp_path / "games.json"
    broken.write_text('{"1": {"genres": ["Action"]}, "2": {"gen', encoding="utf-8")
    apply_dataset(games, broken, report)
    assert report["dataset"] == "partial" and games[1]["genres"] == ["Action"]
