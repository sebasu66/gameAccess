#!/usr/bin/env python
"""Fill the published discovery catalog's missing genres and descriptions from the Steam Games Dataset by hand.

The daily job does this inside `refresh_discovery_catalog.py` (`--dataset`); this script is the same step on its own,
for a one-off run on a catalog already published. The logic is `apps/api/app/dataset_fill.py` (read it for what is
filled and what never is). Nothing is written without --apply.

Files: `games.json` (the one the daily job uses; it is the only one with the short description), `games.csv`, or the
parquet (needs pyarrow, which is not an API dependency: install it in a throwaway environment). They stay under
`.cache/`, which git ignores.
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "apps" / "api"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.catalog_snapshot import stable_json, write_snapshot  # noqa: E402
from app.dataset_fill import fill_from_files  # noqa: E402
from app.genre_normalization import deduce_genres  # noqa: E402
from fill_from_steamdb_dump import load_seed, newest_seed  # noqa: E402

OUTPUT_DIR = REPO_ROOT / "deploy" / "catalog-cache"
CACHE = REPO_ROOT / ".cache" / "hf-steam-games"
DEFAULT_DATASETS = [CACHE / "games.json", CACHE / "games.csv", CACHE / "games.parquet"]
LOG = logging.getLogger("gameaccess.hf-dataset")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, action="append", help="A .json, .csv or .parquet of the dataset; repeat it. Default: the ones in .cache/hf-steam-games.")
    parser.add_argument("--seed-dir", type=Path, default=OUTPUT_DIR)
    parser.add_argument("--output-dir", type=Path, default=OUTPUT_DIR)
    parser.add_argument("--github-ref", default="dev")
    parser.add_argument("--apply", action="store_true", help="Publish the filled catalog; without it only the counts are shown.")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    datasets = args.dataset or [path for path in DEFAULT_DATASETS if path.is_file()]
    if not datasets or not all(path.is_file() for path in datasets):
        raise SystemExit(f"Dataset not found: {datasets or DEFAULT_DATASETS}")

    seed = newest_seed(args.seed_dir)
    games, details = load_seed(seed)
    without = sum(1 for game in games.values() if not game.get("genres") or game.get("genre_source") == "tags")
    LOG.info("Seed %s: %s games, %s without Steam's genres", seed.name, len(games), without)
    report = fill_from_files(games, datasets)
    left = sum(1 for game in games.values() if not game.get("genres"))
    deduced = deduce_genres(games)
    LOG.info("Dataset: %s; without Steam's genres: %s, deduced from tags: %s, with nothing: %s",
             report, left, deduced, sum(1 for game in games.values() if not game.get("genres")))
    if not args.apply:
        LOG.info("Dry run: nothing written. Use --apply to publish.")
        return 0
    manifest_path = args.seed_dir / "catalog-manifest.json"
    coverage = json.loads(manifest_path.read_text(encoding="utf-8")).get("coverage") if manifest_path.exists() else None
    catalog = [(game["id"], app_id, stable_json(game)) for app_id, game in sorted(games.items())]
    artifact, manifest = write_snapshot(catalog, details, args.output_dir, args.github_ref, coverage)
    LOG.info("Published %s and %s", artifact.name, manifest.name)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
