"""What the owner's panel reads from this server: GET /panel/data, counts only, with the panel's own token.
Every installation (BASE, trial, PLUS) says it is open with POST /presence.

The panel itself is a separate app (apps/panel, on Cloudflare): it has to be outside this server to tell when it is down.
It never gets a name, an email or a key.
"""
from __future__ import annotations

import hashlib
import logging
import os
import secrets
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import Session, select

from . import resource_governor
from .accounts import Account
from .api_dependencies import get_session
from .device_access import download_access
from .download_events import DownloadEvent
from .local_database import get_local_session
from .models import ClientErrorReport
from .support import SupportMessage
from .telemetry import DOWNLOADING_WINDOW, ONLINE_WINDOW, ChunkTransfer, ClientPresence, overview
from .viking_chunk_models import VikingChunkJob

logger = logging.getLogger("gameaccess.panel")
router = APIRouter(tags=["Admin panel"])

ARGENTINA = timezone(timedelta(hours=-3))
STARTED = time.time()
DOWNLOAD_ERRORS_BAD = 5  # in one hour
PRESENCE_SECONDS = 5 * 60  # the app reports every two minutes
PLAN_SECONDS = 10 * 60  # how long a plan is remembered, so a heartbeat is not a database read each time

# In memory on purpose: it only says who is open now, and fills again within two minutes of a restart.
_present: dict[str, tuple[float, str, bool]] = {}  # installation -> (seen, plan, downloading)
_plans: dict[str, tuple[float, str, str]] = {}  # hash of the credentials -> (read at, installation, plan)
_lock = threading.Lock()


class Presence(BaseModel):
    downloading: bool = False


@router.post("/presence", status_code=204)
def presence(req: Presence, request: Request, session: Session = Depends(get_session)) -> Response:
    """The app is open. The plan is what the server knows about its session, never what the app says."""
    now = time.monotonic()
    credentials = f"{request.headers.get('Authorization', '')}|{request.headers.get('X-GameAccess-Installation', '')}"
    key = hashlib.sha256(credentials.encode()).hexdigest()
    with _lock:
        known = _plans.get(key)
    if known is None or now - known[0] > PLAN_SECONDS:
        access = download_access(request, session)
        if access is None:
            raise HTTPException(401, "presence_needs_a_session")
        known = (now, access[0], "base" if access[1] == "free" else access[1])
    with _lock:
        if len(_plans) > 5000:
            _plans.clear()
        _plans[key] = known
        _present[known[1]] = (now, known[2], req.downloading)
    return Response(status_code=204)


def _connected(db: Session) -> dict[str, Any]:
    """Who is open now by plan. Older app versions do not report: those with a key are still seen by telemetry."""
    now, wall = time.monotonic(), datetime.now(timezone.utc)
    with _lock:
        for gone in [k for k, v in _present.items() if now - v[0] > PRESENCE_SECONDS]:
            del _present[gone]
        plans = {k: v[1] for k, v in _present.items()}
        downloading = {k for k, v in _present.items() if v[2]}
    for row in db.exec(select(ClientPresence).where(ClientPresence.last_seen_at >= wall - ONLINE_WINDOW)).all():
        plans.setdefault(row.installation_id, "plus" if row.access_tier == "plus" else "base")
    downloading.update(db.exec(select(ChunkTransfer.installation_id).where(ChunkTransfer.served_at >= wall - DOWNLOADING_WINDOW)).all())
    counts = {plan: sum(1 for p in plans.values() if p == plan) for plan in ("base", "trial", "plus")}
    return {"online": len(plans), "downloading": len(downloading), **counts, "peaks_7d": overview(db)["peaks_7d"]}


def _count(session: Session, column, *where) -> int:
    return int(session.exec(select(func.count(column)).where(*where)).one() or 0)


def _people(session: Session) -> dict[str, int]:
    midnight = datetime.now(ARGENTINA).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
    return {"accounts_total": _count(session, Account.id), "accounts_today": _count(session, Account.id, Account.created_at >= midnight)}


def _problems(session: Session, local_session: Session) -> list[dict[str, str]]:
    """What is wrong now. `level` "bad" wakes the phone; `key` keeps the same problem from being told over and over."""
    now = datetime.now(timezone.utc)
    hour, day = now - timedelta(hours=1), now - timedelta(days=1)
    found: list[dict[str, str]] = []

    def add(key: str, level: str, text: str) -> None:
        found.append({"key": key, "level": level, "text": text})

    errors = _count(local_session, DownloadEvent.id, DownloadEvent.status == "error", DownloadEvent.created_at >= hour)
    if errors:
        add("download-errors", "bad" if errors >= DOWNLOAD_ERRORS_BAD else "warn", f"{errors} errores de descarga en la última hora")
    failed = _count(local_session, VikingChunkJob.id, VikingChunkJob.status == "failed", VikingChunkJob.updated_at >= day)
    if failed:
        add("failed-jobs", "warn", f"{failed} trabajos fallidos en 24 h")
    reports = _count(session, ClientErrorReport.id, ClientErrorReport.created_at >= day)
    if reports:
        add("client-errors", "warn", f"{reports} errores de la app en 24 h")
    unread = _count(session, SupportMessage.id, SupportMessage.read_at.is_(None))
    if unread:
        add("unread-messages", "warn", f"{unread} mensajes sin leer")
    return found


@router.get("/panel/data")
def panel_data(request: Request, session: Session = Depends(get_session), local_session: Session = Depends(get_local_session)) -> JSONResponse:
    """Each block fails on its own, so one broken table never hides the rest."""
    token = os.environ.get("GAMEACCESS_PANEL_TOKEN", "")
    if not token:
        raise HTTPException(503, "panel_not_configured")
    if not secrets.compare_digest(request.headers.get("X-Panel-Token", ""), token):
        raise HTTPException(401, "panel_token")
    out: dict[str, Any] = {"uptime_seconds": int(time.time() - STARTED), "problems": []}
    governor = resource_governor.current()
    out["resources"] = governor.snapshot() if governor else None

    def block(name: str, make, db: Session) -> None:
        try:
            out[name] = make(db)
        except Exception:  # noqa: BLE001
            db.rollback()
            logger.warning("panel block %s failed", name, exc_info=True)
            out[name] = None
            out["problems"].append({"key": f"read-{name}", "level": "bad", "text": f"No se pudo leer: {name}"})

    block("clients", _connected, local_session)
    block("people", _people, session)
    block("unread_messages", lambda db: _count(db, SupportMessage.id, SupportMessage.read_at.is_(None)), session)
    try:
        out["problems"] += _problems(session, local_session)
    except Exception:  # noqa: BLE001
        session.rollback()
        logger.warning("panel problems failed", exc_info=True)
        out["problems"].append({"key": "database", "level": "bad", "text": "No se pudo revisar la base de datos"})
    return JSONResponse(out, headers={"Cache-Control": "no-store"})
