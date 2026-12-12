"""Fill a game's missing genres, short description and player categories from a dataset row.

Steam's search and GetItems (what the daily discovery refresh reads) carry neither the genres nor the short description:
only `appdetails`, one game per request, does. The Steam Games Dataset on Hugging Face
(https://huggingface.co/datasets/FronkonGames/steam-games-dataset, MIT, scraped from Steam's own API by its maintainers)
holds them for 154,000 games in one file, so the refresh reads it first and asks Steam only for what is still missing.

Only gaps are filled, and only by exact app id (never by title): a value the catalog already has is not replaced, and
genres deduced from tags (`genre_source`) give way to the dataset's real ones.

Three formats of the same table are read: `games.json` (1 GB, an object keyed by app id: the only one with the short
description and the one the daily job uses), `games.csv` (500 MB, the same rows without the short description) and the
parquet (an older cut). The JSON is read one record at a time: loading it whole would need gigabytes of memory.
"""
from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Iterator

from .genre_normalization import canonical_genres, drop_deduced_genres

# Player-support categories as Steam's store names them. Kept as text because that is what the catalog already stores
# and what the matcher reads.
PLAYER_CATEGORIES = {
    "multi-player", "single-player", "co-op", "shared/split screen",
    "cross-platform multiplayer", "online pvp", "online co-op",
    "shared/split screen co-op", "lan co-op", "pvp",
}


def player_categories(values) -> list[str]:
    if not isinstance(values, list):
        return []
    return [value for value in values if isinstance(value, str) and value.strip().lower() in PLAYER_CATEGORIES]


def new_report() -> dict:
    return {"seen": 0, "matched": 0, "genres": 0, "descriptions": 0, "categories": 0}


def fill_game(game: dict, record: dict, report: dict) -> None:
    """Copy what the game lacks from one dataset row. A value the game already has is never replaced."""
    genres = canonical_genres(record.get("genres"))
    if genres and (not game.get("genres") or game.get("genre_source") == "tags"):
        game["genres"] = genres
        game.pop("genre_source", None)
        report["genres"] += 1
    description = record.get("short_description")
    if isinstance(description, str) and description.strip() and not game.get("short_description"):
        game["short_description"] = description.strip()
        report["descriptions"] += 1
    categories = player_categories(record.get("categories"))
    if categories and not game.get("categories"):
        game["categories"] = categories
        report["categories"] += 1


def fill_from_records(games: dict[int, dict], records) -> dict:
    report = new_report()
    for record in records:
        report["seen"] += 1
        try:
            app_id = int(record.get("appID"))
        except (TypeError, ValueError):
            continue
        game = games.get(app_id)
        if game is None:
            continue
        report["matched"] += 1
        fill_game(game, record, report)
    return report


def split_list(value) -> list[str]:
    """The CSV writes a list as one comma-separated text."""
    return [part.strip() for part in str(value or "").split(",") if part.strip()]


def read_csv_records(path: Path) -> Iterator[dict]:
    csv.field_size_limit(1 << 30)
    with path.open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            yield {"appID": row.get("AppID"), "genres": split_list(row.get("Genres")), "categories": split_list(row.get("Categories"))}


def iter_json_object(path: Path, chunk: int = 1 << 22) -> Iterator[tuple[str, dict]]:
    """The (key, value) pairs of a big JSON object, one at a time, without holding the whole file."""
    decoder = json.JSONDecoder()
    blanks = " \t\r\n"
    with path.open(encoding="utf-8") as handle:
        buffer, pos, started = handle.read(chunk), 0, False
        while True:
            while pos < len(buffer) and buffer[pos] in blanks + ",":
                pos += 1
            if pos >= len(buffer):
                more = handle.read(chunk)
                if not more:
                    return
                buffer, pos = buffer[pos:] + more, 0
                continue
            if not started:
                if buffer[pos] != "{":
                    raise ValueError("The dataset is not a JSON object")
                started, pos = True, pos + 1
                continue
            if buffer[pos] == "}":
                return
            try:
                key, end = decoder.raw_decode(buffer, pos)
                while end < len(buffer) and buffer[end] in blanks + ":":
                    end += 1
                value, end = decoder.raw_decode(buffer, end)
            except ValueError:
                more = handle.read(chunk)
                if not more:
                    raise
                buffer, pos = buffer[pos:] + more, 0
                continue
            yield key, value
            pos = end


def read_json_records(path: Path, chunk: int = 1 << 22) -> Iterator[dict]:
    for app_id, value in iter_json_object(path, chunk):
        if isinstance(value, dict):
            yield {"appID": app_id, "genres": value.get("genres"), "short_description": value.get("short_description"),
                   "categories": value.get("categories")}


def read_parquet_records(path: Path) -> Iterator[dict]:
    try:
        import pyarrow.parquet as parquet
    except ImportError as error:  # pragma: no cover - depends on the machine
        raise SystemExit("pyarrow is needed to read the parquet: pip install pyarrow (in a throwaway environment)") from error
    yield from parquet.read_table(path, columns=["appID", "genres", "short_description", "categories"]).to_pylist()


def read_records(path: Path) -> Iterator[dict]:
    suffix = path.suffix.lower()
    if suffix == ".json":
        return read_json_records(path)
    if suffix == ".csv":
        return read_csv_records(path)
    return read_parquet_records(path)


def fill_from_files(games: dict[int, dict], paths: list[Path]) -> dict:
    """Fill the catalog from each file in turn; genres deduced from tags in an earlier run go first."""
    drop_deduced_genres(games)
    total = new_report()
    for path in paths:
        found = fill_from_records(games, read_records(path))
        total = {key: total[key] + found[key] for key in total}
    return total
