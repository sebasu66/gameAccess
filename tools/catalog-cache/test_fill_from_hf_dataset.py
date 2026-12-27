"""The dataset fills only gaps, by exact app id, and real genres replace the ones deduced from tags."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "apps" / "api"))

from app.dataset_fill import fill_from_records, iter_json_object, read_csv_records, read_json_records, split_list  # noqa: E402


def test_gaps_are_filled_and_existing_values_are_kept():
    games = {
        1: {"id": 1, "genres": [], "short_description": ""},
        2: {"id": 2, "genres": ["Action"], "short_description": "Mine", "categories": ["Co-op"]},
        3: {"id": 3, "genres": ["Racing"], "genre_source": "tags"},
        4: {"id": 4, "genres": []},
    }
    records = [
        {"appID": 1, "genres": ["Carreras", "Racing", "Simulation"], "short_description": " Rally. ", "categories": ["Single-player", "Steam Cloud"]},
        {"appID": "2", "genres": ["Strategy"], "short_description": "Theirs", "categories": ["Single-player"]},
        {"appID": 3, "genres": ["Racing", "Sports"], "short_description": None, "categories": []},
        {"appID": 99, "genres": ["Action"]},
        {"appID": None, "genres": ["Action"]},
        {"appID": 4, "genres": [], "short_description": "", "categories": None},
    ]
    report = fill_from_records(games, records)
    assert games[1] == {"id": 1, "genres": ["Racing", "Simulation"], "short_description": "Rally.", "categories": ["Single-player"]}
    assert games[2] == {"id": 2, "genres": ["Action"], "short_description": "Mine", "categories": ["Co-op"]}
    assert games[3] == {"id": 3, "genres": ["Racing", "Sports"]}
    assert games[4] == {"id": 4, "genres": []}
    assert report == {"seen": 6, "matched": 4, "genres": 2, "descriptions": 1, "categories": 1}


def test_the_csv_writes_lists_as_comma_separated_text(tmp_path):
    assert split_list("Racing, Simulation,Sports ") == ["Racing", "Simulation", "Sports"]
    assert split_list("") == [] and split_list(None) == []
    path = tmp_path / "games.csv"
    header = "AppID,Name,Genres,Categories,About the game"
    row = '690790,DiRT Rally 2.0,"Racing,Simulation","Single-player,Steam Cloud","Long, long text"'
    path.write_text(header + "\n" + row + "\n", encoding="utf-8")
    assert list(read_csv_records(path)) == [{"appID": "690790", "genres": ["Racing", "Simulation"], "categories": ["Single-player", "Steam Cloud"]}]


def test_a_big_json_object_is_read_one_record_at_a_time_across_chunk_boundaries(tmp_path):
    games = {str(app_id): {"name": f"Game {app_id}", "genres": ["Racing", "Sim, ulation"], "short_description": "x" * 40,
                           "categories": ["Single-player"], "nested": {"a": [1, 2, {"b": "}{,"}]}} for app_id in range(1, 40)}
    path = tmp_path / "games.json"
    path.write_text(json.dumps(games, indent=4), encoding="utf-8")
    for chunk in (7, 64, 1000, 1 << 22):
        found = dict(iter_json_object(path, chunk))
        assert found == games, chunk
    records = list(read_json_records(path, chunk=50))
    assert records[0] == {"appID": "1", "genres": ["Racing", "Sim, ulation"], "short_description": "x" * 40, "categories": ["Single-player"]}
    assert len(records) == 39


def test_an_empty_or_truncated_json_object_does_not_hide_what_was_read(tmp_path):
    empty = tmp_path / "empty.json"
    empty.write_text("{}", encoding="utf-8")
    assert list(iter_json_object(empty)) == []
    cut = tmp_path / "cut.json"
    cut.write_text('{"1": {"genres": ["Action"]}, "2": {"genres": ["Rac', encoding="utf-8")
    seen = []
    try:
        for key, value in iter_json_object(cut, 8):
            seen.append(key)
    except ValueError:
        pass
    assert seen == ["1"]
