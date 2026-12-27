"""The download queue: the one place that decides which downloads run, wait, pause or resume.

The desktop app only sends orders (enqueue, pause, resume, cancel, move, remove) and shows the state; Rust only
starts this process. Every download still runs in its own worker process (`digital_downloader.py`); this module
starts, pauses and stops those workers and reads their status files.

Rules (the plan comes from the app with its activation):
- Every plan runs 4 downloads at a time. A paused download does not take a place: pausing one lets the next
  queued one start, and resuming a paused one waits for a free place.
- The queue order is the start order; queued downloads can be moved up or down.
- The plans differ in the server: BASE gets what ViKiNG already holds, the trial one TorBox download at a time.
- Closing the app stops the workers without deleting anything; the downloads that were running resume when the
  app opens again (each transfer resumes from what is on disk). User-paused downloads stay paused.
"""
from __future__ import annotations

import json
import os
import threading
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Callable, Protocol

ACTIVE_PHASES = ("preparing", "downloading", "decompressing", "installing", "cancelling")
TERMINAL_PHASES = ("completed", "error", "cancelled", "interrupted", "external")
STOPPED_PHASES = ("error", "interrupted")   # ended without finishing: kept across restarts so they can go on
KEPT_STATUS = ("errorCode", "errorDetail", "resumeStep", "statusText")
STALE_SECONDS = 20.0          # an active worker that has not written its status for this long has stopped
# Downloads at a time. The plans differ in what the server does for each: BASE only hands over what it already holds,
# the trial accelerates one download at a time, PLUS all of them.
LIMITS = {"base": 4, "trial": 4, "plus": 4}


class QueueError(ValueError):
    """An order the queue refuses; the message is shown to the player."""


@dataclass
class Job:
    app_id: int
    name: str
    source: str
    delivery: str = "download"
    auto_installed: bool = False
    keep_archive: bool = False
    source_title: str = ""      # the download as its source names it, kept with the install (two downloads can differ)
    source_provider: str = ""
    # The torrents that race for this download, as the server allowed them (source_race.RacePlan); None: no race.
    race: dict | None = None
    # The player asked for the normal download (the torrent with this PC's own client), without the server's help.
    direct_only: bool = False
    accelerated: bool = False    # its session lets the server fetch from TorBox
    # What the file host asks for with the link (a source plugin resolved it): cookie, referer...
    headers: dict | None = None
    # waiting: queued for a place; active: a worker is moving data (the only state that takes a place);
    # paused: the player paused it; cancelling: its worker is winding down; done: finished
    state: str = "waiting"
    worker_alive: bool = False   # a worker process exists for it (also while paused)
    phase: str = "queued"        # what the player sees, from the worker's status when there is one
    status: dict = field(default_factory=dict)
    error: str = ""


class Workers(Protocol):
    def start(self, job: Job, chunk_session: str | None) -> None: ...
    def control(self, app_id: int, action: str) -> None: ...
    def stop(self, app_id: int) -> None: ...
    def status(self, app_id: int) -> tuple[dict | None, float | None]: ...  # (status, seconds since written)
    def alive(self, app_id: int) -> bool: ...


def is_torrent(source: str) -> bool:
    value = source.strip().lower()
    return value.startswith("magnet:") or value.split("?")[0].endswith(".torrent")


class DownloadQueue:
    def __init__(self, workers: Workers, state_file: Path | None = None, clock=time.monotonic,
                 resume_point: Callable[[int], dict] | None = None, discard: Callable[[int, str], None] | None = None,
                 accept_executable: Callable[[int, str, str], None] | None = None):
        self.workers = workers
        # The player says which file is the game and that it is done (storage + options): see `accept`.
        self.accept_executable = accept_executable or (lambda app_id, name, executable: None)
        # Aborting a download that stopped: removes what it left on disk to go on from (storage.abandon_download).
        self.discard = discard or (lambda app_id, name: None)
        # Where an unfinished download stopped, kept with its install (storage.resume_point plus the game's name):
        # lets a retry go on after the app was closed, without the plugin.
        self.resume_point = resume_point or (lambda app_id: {})
        self.state_file = state_file
        self.clock = clock
        self.tier: str | None = None
        self.chunk_session: str | None = None
        self.jobs: dict[int, Job] = {}
        self.order: list[int] = []   # queue order of waiting jobs (first starts first)
        self.lock = threading.RLock()

    # ------------------------------------------------------------------ configuration
    @property
    def limit(self) -> int:
        return LIMITS.get(self.tier or "", 0)

    def configure(self, tier: str | None, chunk_session: str | None) -> None:
        """The plan and the server session (PLUS) the app is activated with; without a plan nothing starts."""
        with self.lock:
            self.tier = tier if tier in LIMITS else None
            self.chunk_session = chunk_session or None
            self.pump()

    def suspend(self) -> None:
        """The activation ended: nothing runs or starts until a plan is configured again; pending downloads pause."""
        with self.lock:
            self.tier, self.chunk_session = None, None
            for job in self.jobs.values():
                if job.state == "active":
                    self.workers.control(job.app_id, "pause")
                    job.state = "paused"
                elif job.state == "waiting":
                    job.state, job.phase = "paused", "paused"
            self.order.clear()
            self._save()

    # ------------------------------------------------------------------ orders
    def enqueue(self, app_id: int, name: str, source: str, delivery: str = "download",
                auto_installed: bool = False, keep_archive: bool = False, source_title: str = "",
                source_provider: str = "", race: dict | None = None, direct_only: bool = False,
                headers: dict | None = None) -> Job:
        with self.lock:
            source = (source or "").strip()
            if not source:
                raise QueueError(f"El juego '{name}' no tiene fuentes de descarga disponibles.")
            current = self.jobs.get(app_id)
            if current and current.state != "done":
                return current  # already queued or running: asking again changes nothing
            job = Job(app_id=app_id, name=name, source=source, delivery=delivery or "download",
                      auto_installed=auto_installed, keep_archive=keep_archive,
                      source_title=source_title or "", source_provider=source_provider or "",
                      race=race if isinstance(race, dict) else None, direct_only=direct_only,
                      headers=headers if isinstance(headers, dict) and headers else None)
            self.jobs[app_id] = job
            self.order.append(app_id)
            self.pump()
            return job

    def retry(self, app_id: int, direct_only: bool = False) -> Job:
        """Go on with a download that stopped (error, interrupted, no room): its worker continues from the step it
        reached (an archive already downloaded is only unpacked). Works from the queue's own record or, after a
        restart, from what the install remembers. `direct_only`: the normal download, without the server (when the
        accelerated one failed, the player can choose it)."""
        with self.lock:
            job = self.jobs.get(app_id)
            if job and job.state != "done":
                return job
            if job and job.phase != "cancelled":
                return self.enqueue(job.app_id, job.name, job.source, job.delivery, job.auto_installed, job.keep_archive,
                                    job.source_title, job.source_provider, direct_only=direct_only)
            point = self.resume_point(app_id) or {}
            if not point.get("source"):
                raise QueueError("No hay una descarga sin terminar para continuar; descargalo de nuevo.")
            return self.enqueue(app_id, str(point.get("name") or ""), str(point["source"]), str(point.get("delivery") or "download"),
                                bool(point.get("auto_installed")), False, str(point.get("source_title") or ""),
                                str(point.get("source_provider") or ""), direct_only=direct_only)

    def accept(self, app_id: int, executable: str) -> Job | None:
        """The player says "this is the game's executable, it is done" for a download that stopped (the files are in the
        game's folder but the check did not find the program, or the install broke at the last step). The executable is
        remembered for Play, the game's folder is marked ready, and the download ends as completed."""
        with self.lock:
            job = self.jobs.get(app_id)
            if job and (job.state != "done" or job.phase not in STOPPED_PHASES):
                raise QueueError("Solo se puede dar por terminada una descarga que se detuvo.")
            name = job.name if job else str((self.resume_point(app_id) or {}).get("name") or "")
            self.accept_executable(app_id, name, executable)
            if job:
                self._finish(job, "completed")
                self._save()
            return job

    def pause(self, app_id: int) -> None:
        with self.lock:
            job = self._job(app_id)
            if job.state == "waiting":
                self.order.remove(app_id)
                job.state, job.phase = "paused", "paused"
            elif job.state == "done" and job.phase in STOPPED_PHASES:
                # Stopped for lack of room (or any stop): it waits paused while the player makes room, and resumes
                # from what is on disk.
                job.state, job.phase, job.error = "paused", "paused", ""
            elif job.state == "active":
                self.workers.control(app_id, "pause")
                # Its place goes to the next one; the row says "paused" at once (the worker confirms it in its status).
                job.state, job.phase = "paused", "paused"
                self.pump()
            self._save()

    def resume(self, app_id: int) -> None:
        with self.lock:
            job = self._job(app_id)
            if job.state != "paused":
                return
            job.state, job.phase = "waiting", "queued"
            self.order.append(app_id)
            self.pump()

    def cancel(self, app_id: int) -> None:
        with self.lock:
            job = self._job(app_id)
            if job.state == "done":
                # Aborting one that stopped (error, interrupted): no worker is left, so its leftovers go from here
                # and the row says it was cancelled (it used to stay as it was: the abort did nothing).
                if job.phase in STOPPED_PHASES:
                    try:
                        self.discard(app_id, job.name)
                    finally:
                        self._finish(job, "cancelled")
                        self._save()
                return
            if app_id in self.order:
                self.order.remove(app_id)
            if job.worker_alive:
                self.workers.control(app_id, "cancel")  # the worker removes what it downloaded and reports "cancelled"
                # It keeps its place until its worker has really stopped (Seba, 2026-11-16): the next download does not
                # start on top of one still deleting its files.
                job.state, job.phase = "cancelling", "cancelling"
            else:
                self._finish(job, "cancelled")
            self.pump()

    def move(self, app_id: int, delta: int) -> None:
        with self.lock:
            if app_id not in self.order:
                return
            index = self.order.index(app_id)
            target = max(0, min(len(self.order) - 1, index + delta))
            self.order.insert(target, self.order.pop(index))
            self._save()

    def remove(self, app_id: int) -> None:
        """Forget a finished download (its row in the history)."""
        with self.lock:
            job = self.jobs.get(app_id)
            if job is None:
                return
            if job.state != "done":
                raise QueueError("Cancelá la descarga antes de quitarla de la lista.")
            del self.jobs[app_id]
            self._save()

    # ------------------------------------------------------------------ scheduling
    def running(self) -> int:
        """Places taken: the downloads moving data and the ones still winding down a cancel."""
        return sum(1 for job in self.jobs.values() if job.state in ("active", "cancelling"))

    def pump(self) -> None:
        """Start (or resume) waiting downloads while there are free places."""
        with self.lock:
            while self.order and self.running() < self.limit:
                job = self.jobs[self.order.pop(0)]
                job.state, job.error = "active", ""
                if job.worker_alive:
                    self.workers.control(job.app_id, "resume")
                else:
                    job.phase, job.status = "preparing", {}
                    try:
                        self.workers.start(job, self._session_for(job))
                        job.worker_alive = True
                    except Exception as exc:  # noqa: BLE001 - shown to the player
                        self._finish(job, "error", f"No se pudo iniciar la descarga: {exc}")
            self._save()

    def _session_for(self, job: Job) -> str | None:
        """The server session a starting download gets, limited by the plan ("vikingOnly": nothing from TorBox)."""
        if not self.chunk_session or job.direct_only:
            job.accelerated = False
            return None
        taken = any(other.accelerated and other.state == "active" and other is not job for other in self.jobs.values())
        job.accelerated = self.tier == "plus" or (self.tier == "trial" and not taken)
        if job.accelerated:
            return self.chunk_session
        try:
            return json.dumps({**json.loads(self.chunk_session), "vikingOnly": True})
        except (ValueError, TypeError):
            return None

    def tick(self) -> None:
        """Read every worker's status: follow its phase, notice when it ends or stops answering."""
        with self.lock:
            for job in list(self.jobs.values()):
                if not job.worker_alive:
                    continue
                status, age = self.workers.status(job.app_id)
                if status:
                    job.status = status
                    phase = str(status.get("phase") or "")
                    if phase in TERMINAL_PHASES:
                        self._finish(job, phase, str(status.get("error") or ""))
                        continue
                    # What the player ordered shows at once and stays until it is over: a worker still writing
                    # "downloading" for a moment does not take a cancelled or paused row back.
                    if job.state == "cancelling":
                        job.phase = "cancelling"
                    elif job.state == "paused":
                        job.phase = "paused"
                    elif job.state != "waiting":
                        job.phase = phase or job.phase
                if not self.workers.alive(job.app_id):
                    if job.state == "cancelling":
                        self._finish(job, "cancelled")
                    else:
                        self._finish(job, "interrupted", "El proceso de descarga se cerró sin terminar. Reintentá la descarga.")
                elif job.state == "cancelling" and age is not None and age > STALE_SECONDS:
                    # A worker that stopped answering while cancelling would hold its place for ever.
                    self.workers.stop(job.app_id)
                    self._finish(job, "cancelled")
                elif job.state == "active" and age is not None and age > STALE_SECONDS:
                    self.workers.stop(job.app_id)
                    self._finish(job, "interrupted", "El motor dejó de actualizar su estado. Reintentá la descarga.")
            self.pump()

    def _finish(self, job: Job, phase: str, error: str = "") -> None:
        job.state, job.phase, job.worker_alive = "done", phase, False
        job.error = error
        if job.app_id in self.order:
            self.order.remove(job.app_id)

    def _job(self, app_id: int) -> Job:
        job = self.jobs.get(app_id)
        if job is None:
            raise QueueError("Esa descarga no existe.")
        return job

    # ------------------------------------------------------------------ state
    def snapshot(self) -> dict[str, Any]:
        with self.lock:
            return {
                "tier": self.tier, "limit": self.limit, "running": self.running(),
                "jobs": [{
                    "appId": job.app_id, "name": job.name, "phase": job.phase, "state": job.state,
                    "position": self.order.index(job.app_id) if job.app_id in self.order else -1,
                    "error": job.error or str(job.status.get("error") or ""), "status": job.status,
                    "route": str(job.status.get("route") or ""),
                } for job in self.jobs.values()],
            }

    def _save(self) -> None:
        if self.state_file is None:
            return
        pending = [job for job in self.jobs.values() if job.state not in ("done", "cancelling")]  # a cancel is never resumed
        # A download that stopped (error, interrupted) keeps its row after a restart: what it downloaded is still on
        # disk and the row is where the player goes on with it.
        stopped = [job for job in self.jobs.values() if job.state == "done" and job.phase in STOPPED_PHASES]
        data = {"order": [i for i in self.order if i in self.jobs],
                "jobs": [{**asdict(job), "status": {}} for job in pending]
                        + [{**asdict(job), "status": {k: job.status[k] for k in KEPT_STATUS if k in job.status}} for job in stopped]}
        temp = self.state_file.with_suffix(".tmp")
        try:
            self.state_file.parent.mkdir(parents=True, exist_ok=True)
            temp.write_text(json.dumps(data), encoding="utf-8")
            os.replace(temp, self.state_file)
        except OSError:
            pass

    def restore(self) -> None:
        """At start: downloads that were running wait again (first, in their order); paused ones stay paused."""
        if self.state_file is None:
            return
        try:
            data = json.loads(self.state_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return
        with self.lock:
            resumed: list[int] = []
            for raw in data.get("jobs", []):
                try:
                    job = Job(**{k: v for k, v in raw.items() if k in Job.__dataclass_fields__})
                except TypeError:
                    continue
                job.worker_alive = False
                if job.state == "done":
                    if job.phase in STOPPED_PHASES:  # stays stopped until the player goes on with it
                        self.jobs[job.app_id] = job
                    continue
                job.status, job.error = {}, ""
                if job.state == "paused":
                    job.phase = "paused"
                else:
                    if job.state == "active":
                        resumed.append(job.app_id)
                    job.state, job.phase = "waiting", "queued"
                self.jobs[job.app_id] = job
            waiting = [i for i in data.get("order", []) if i in self.jobs and self.jobs[i].state == "waiting"]
            rest = [i for i, job in self.jobs.items() if job.state == "waiting" and i not in resumed and i not in waiting]
            self.order = resumed + [i for i in waiting if i not in resumed] + rest
            self._save()

    def shutdown(self) -> None:
        """The app is closing: stop every worker (nothing is deleted) and remember what to resume."""
        with self.lock:
            for job in self.jobs.values():
                if job.worker_alive:
                    self.workers.stop(job.app_id)
            self._save()
