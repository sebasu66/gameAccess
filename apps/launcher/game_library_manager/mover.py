"""Moving a game folder into the library with its progress, as a freeze shows its own (freezer.FreezeProgress).

On the same disk the folder is only renamed: instant, nothing to show. To another disk every file is copied in pieces,
the bytes written going to the progress file a few times a second (the desktop draws it in the game's row), and the
original folder goes only once every file was copied. A cancel or a pause from the app (freeze_control) is looked at
between two pieces: cancelled, the half-made copy goes and the original was never touched.

Each game moves on its own and whole (Seba, 2026-11-18): the copy is made in a hidden folder beside the target
(`staging_of`), every file is checked against the original (same size), the folder then takes the game's name, and
only after that does the original go. A scan never sees a half-made game, and a cancel leaves the game as it was.

A copy cut short any other way (the app or the computer went off, a disk error) keeps what it copied: `resume=True`
goes on from there. A file already copied whole (same size and date) is skipped; the file that was being copied goes
on from where it stopped once its last piece is checked against the original, else it is copied again.
"""
from __future__ import annotations
import os
import shutil
import time
from pathlib import Path

from .freeze_control import FreezeCancelled
from game_download_manager.ui_text import ui

CHUNK = 8 * 1024 * 1024
# A file this big gets its own line in the game's log when it is done (smaller ones would flood it).
BIG_FILE = 512 * 1024 * 1024
# How much of a half-copied file is compared with the original before going on from its end.
OVERLAP = 16 * 1024 * 1024


class _Silent:
    """No progress file (a move asked by another path, or a test)."""
    def total(self, size): pass
    def step(self, name): pass
    def advance(self, share, done=None, file=None): pass
    def event(self, kind, **values): pass


def _same_bytes(a, b, offset: int, length: int) -> bool:
    a.seek(offset)
    b.seek(offset)
    while length > 0:
        size = min(CHUNK, length)
        if a.read(size) != b.read(size):
            return False
        length -= size
    return True


def resume_offset(source: Path, copy: Path) -> int:
    """Where to go on copying `source` into the half-made `copy`: its end when its last piece matches, else 0."""
    have, size = copy.stat().st_size, source.stat().st_size
    if have == 0 or have > size:
        return 0
    overlap = min(have, OVERLAP)
    with open(source, "rb") as original, open(copy, "rb") as copied:
        return have if _same_bytes(original, copied, have - overlap, overlap) else 0


def _copied_whole(source: Path, copy: Path) -> bool:
    try:
        a, b = source.stat(), copy.stat()
    except OSError:
        return False
    return a.st_size == b.st_size and abs(a.st_mtime - b.st_mtime) < 2


def staging_of(target: Path) -> Path:
    """Where a game is copied before it takes its name in the target disk."""
    target = Path(target)
    return target.parent / f".{target.name}.ga-moving"


def _verify(files: list[Path], source: Path, copy: Path) -> None:
    """Every file of the original is in the copy, whole. Raises before the original is touched."""
    for path in files:
        twin = copy / path.relative_to(source)
        try:
            if twin.stat().st_size != path.stat().st_size:
                raise RuntimeError(ui("lxCopyIncomplete", file=str(path.relative_to(source))))
        except FileNotFoundError:
            raise RuntimeError(ui("lxCopyMissing", file=str(path.relative_to(source)))) from None


def move_folder(source: Path, target: Path, progress=None, checkpoint=lambda: None, clock=time.time, resume: bool = False) -> dict:
    """Move `source` to `target`. `target` must not exist, unless `resume` (a copy cut short to go on with).
    Returns {"renamed": bool, "bytes": int, "files": int, "resumed_bytes": int}."""
    progress = progress or _Silent()
    source, target = Path(source), Path(target)
    files = [path for path in source.rglob("*") if path.is_file() and not path.is_symlink()]
    total = sum(path.stat().st_size for path in files)
    progress.total(total)
    progress.event("files", count=len(files), bytes=total)
    progress.step("move")
    staging = staging_of(target)
    # An older copy cut short sits in the target itself (before the staging folder existed): it goes on there.
    if resume and not staging.is_dir() and target.is_dir():
        staging = target
    resuming = resume and staging.is_dir()
    if not resuming and staging.is_dir() and staging != target:
        shutil.rmtree(staging, ignore_errors=True)   # an old half-made copy nobody goes on with
    if not resuming:
        try:
            os.rename(source, target)
            progress.event("renamed")
            progress.advance(1.0, total)
            return {"renamed": True, "bytes": total, "files": len(files), "resumed_bytes": 0}
        except OSError:
            pass  # another disk (or a file in use): copied piece by piece below
    done = kept = 0
    started = clock()
    try:
        for directory in [source, *(path for path in source.rglob("*") if path.is_dir() and not path.is_symlink())]:
            (staging / directory.relative_to(source)).mkdir(parents=True, exist_ok=True)
        for path in files:
            relative = path.relative_to(source)
            destination = staging / relative
            start = 0
            if resuming and destination.is_file():
                if _copied_whole(path, destination):
                    done += path.stat().st_size
                    kept += path.stat().st_size
                    progress.advance(done / total if total else 1.0, done, str(relative))
                    continue
                start = resume_offset(path, destination)
            with open(path, "rb") as reader, open(destination, "r+b" if start else "wb") as writer:
                if start:
                    reader.seek(start)
                    writer.seek(start)
                    writer.truncate()
                    done += start
                    kept += start
                while True:
                    checkpoint()
                    piece = reader.read(CHUNK)
                    if not piece:
                        break
                    writer.write(piece)
                    done += len(piece)
                    progress.advance(done / total if total else 1.0, done, str(relative))
            shutil.copystat(path, destination, follow_symlinks=False)
            if path.stat().st_size >= BIG_FILE:
                progress.event("file", name=str(relative), bytes=path.stat().st_size)
    except FreezeCancelled:
        shutil.rmtree(staging, ignore_errors=True)   # cancelled on purpose: the half-made copy goes, the original is untouched
        raise
    if kept:
        progress.event("resumed", bytes=kept)
    _verify(files, source, staging)
    progress.event("copied", bytes=done, seconds=round(clock() - started, 1))
    if staging != target:
        os.rename(staging, target)   # the game appears in the target disk only now, whole
    progress.step("clear")
    try:
        shutil.rmtree(source)
    except OSError as error:
        # Every file is in the library already: a file the original folder keeps open is only a leftover to delete.
        progress.event("leftover", folder=str(source), error=str(error))
    progress.advance(1.0, done)
    return {"renamed": False, "bytes": done, "files": len(files), "resumed_bytes": kept}
