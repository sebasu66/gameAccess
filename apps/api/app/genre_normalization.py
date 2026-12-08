"""Genre concepts for the catalog pipeline, applied before a package is hashed.

The catalog mixes Steam's English genre list, translated legacy values and
community labels: 100 distinct values for roughly 45 concepts (``Free To Play`` /
``Free to Play``, ``Sport`` / ``Sports`` / ``Deportes``, ``Racing`` / ``Carreras``).
Every known value is rewritten to the concept's canonical English name, so the
published seed is already clean. The client resolves the same table to stable
concept ids (``racing``) and never compares against Steam's text.

The table is ``genre_concepts.json`` and must stay identical to
``apps/desktop/src/genreConcepts.json``; a test enforces it. A value that matches
no alias is kept as written, never guessed.
"""
from __future__ import annotations

import json
import unicodedata
from pathlib import Path
from typing import Iterable

_TABLE = json.loads((Path(__file__).with_name("genre_concepts.json")).read_text(encoding="utf-8"))


def _key(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value)
    return " ".join("".join(c for c in decomposed if not unicodedata.combining(c)).lower().split())


NOT_A_GENRE = frozenset(_key(value) for value in _TABLE["not_a_genre"])
# Genres Steam also shows as community tags; the only ones a game's tags can stand in for.
TAG_DERIVED = frozenset(_key(value) for value in _TABLE["tag_derived"])
CONCEPTS: list[dict] = _TABLE["concepts"]
# Normalized alias, label or id -> concept.
_BY_KEY: dict[str, dict] = {}
for _concept in CONCEPTS:
    for _alias in (_concept["id"].replace("_", " "), _concept["canonical"], _concept["label"], *_concept["aliases"]):
        _BY_KEY[_key(_alias)] = _concept


def concept_for(raw: object) -> dict | None:
    if not isinstance(raw, str):
        return None
    return _BY_KEY.get(_key(raw.strip())) if raw.strip() else None


def canonical_genre(raw: object) -> str | None:
    """Canonical English name, or None when the value is not a genre at all."""
    if not isinstance(raw, str):
        return None
    trimmed = raw.strip()
    if not trimmed:
        return None
    key = _key(trimmed)
    if key in NOT_A_GENRE:
        return None
    concept = _BY_KEY.get(key)
    return concept["canonical"] if concept else trimmed


def canonical_genres(values: Iterable[object] | None) -> list[str]:
    """Canonical, de-duplicated genres in first-seen order."""
    seen: set[str] = set()
    result: list[str] = []
    for value in values or []:
        genre = canonical_genre(value)
        if genre is None:
            continue
        key = _key(genre)
        if key in seen:
            continue
        seen.add(key)
        result.append(genre)
    return result


def genres_from_tags(tags: Iterable[object] | None) -> list[str]:
    """Genres a game's Steam tags stand for, for a game whose store details never arrived.

    Only the genres in ``tag_derived`` (Action, Racing, Indie...): the rest of the tags (Puzzle, Shooter, Arcade) are
    voted by players and are not Steam genres. Measured on 41,000 games that have both: of the genres the tags give,
    80-97 % are in Steam's list, and they find 77-96 % of Steam's (Early Access 60 %). Good enough to be found by a
    genre filter, so it is used only when the real list is empty and is replaced when Steam's own list arrives.
    """
    return [genre for genre in canonical_genres(tags) if _key(genre) in TAG_DERIVED]


def normalize_payload_genres(payload: str) -> str:
    """Rewrite one catalog_game payload with canonical genres.

    Returns the payload unchanged when it is not a JSON object or its genres
    already are canonical, so a clean package keeps its byte-for-byte revision.
    """
    try:
        game = json.loads(payload)
    except (TypeError, ValueError):
        return payload
    if not isinstance(game, dict) or not isinstance(game.get("genres"), list):
        return payload
    cleaned = canonical_genres(game["genres"])
    if cleaned == game["genres"]:
        return payload
    game["genres"] = cleaned
    return json.dumps(game, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def normalize_catalog_rows(rows: list[tuple[int, int | None, str]]) -> list[tuple[int, int | None, str]]:
    return [(game_id, app_id, normalize_payload_genres(payload)) for game_id, app_id, payload in rows]


def drop_deduced_genres(games: dict) -> int:
    """Genres deduced from tags in an earlier run go first, so Steam's own list replaces them when it has arrived."""
    dropped = 0
    for game in games.values():
        if game.pop("genre_source", None) == "tags":
            game["genres"] = []
            dropped += 1
    return dropped


def deduce_genres(games: dict) -> int:
    """A game Steam's search found has tags but no genres, because the store details are never asked for it here.

    Its genres are deduced from its tags and marked (``genre_source``), so a genre filter finds it.
    """
    deduced = 0
    for game in games.values():
        if game.get("genres"):
            continue
        genres = genres_from_tags(game.get("tags"))
        if genres:
            game["genres"] = genres
            game["genre_source"] = "tags"
            deduced += 1
    return deduced
