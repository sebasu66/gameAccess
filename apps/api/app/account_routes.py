"""A player's own account (vault/Tareas.md L3): register and sign in from the app; optional, BASE needs none.

The account is US.1's `account` row (accounts.py), now also made by the player with a name, an email and a password.
Signing in gives a session token that the app keeps on that PC until the player signs out; only its SHA-256 is stored.
When a player registers or signs in, the PLUS key already activated on that installation is tied to the account: if
the account had no running PLUS, it takes the key's end date, so tying a key never shortens it (accounts.sync_keys
then makes the key follow the account, as with the keys Seba ties in /admin).
"""
from __future__ import annotations

import secrets
import threading
import time
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlmodel import Field as SQLField
from sqlmodel import Session, SQLModel, select

from .access_keys import AccessKey, canonical_installation_id, digest, reveal_key, utc
from .accounts import Account, check_password, create_account, grant_trial_key, link_key, normalize_email, now_utc, plus_active
from .api_dependencies import get_session
from .password_link import send_password_link
from .steam_link_routes import public_base
from .trials import AccountTrial, TrialGrant, seconds_left

router = APIRouter()

# Guessing passwords: ten tries in fifteen minutes per email and per address; registering: five an hour per address.
LOGIN_TRIES, LOGIN_WINDOW = 10, 900
REGISTER_TRIES, REGISTER_WINDOW = 5, 3600
_attempts: dict[str, list[float]] = {}
_lock = threading.Lock()


class AccountSession(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    account_id: int = SQLField(index=True)
    token_hash: str = SQLField(index=True, unique=True)
    installation_id: str = ""
    created_at: datetime
    last_seen_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)
    language: str = Field(default="es", max_length=5)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)


def _allow(keys: list[str], tries: int, window: int, now: float) -> bool:
    with _lock:
        recent = {key: [t for t in _attempts.get(key, []) if now - t < window] for key in keys}
        _attempts.update(recent)
        if any(len(times) >= tries for times in recent.values()):
            return False
        for key, times in recent.items():
            _attempts[key] = [*times, now]
        return True


def _installation(request: Request) -> str:
    try:
        return canonical_installation_id(request.headers.get("X-GameAccess-Installation", ""))
    except ValueError as exc:
        raise HTTPException(400, "installation_required") from exc


def _address(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def attach_installation_keys(session: Session, account: Account, installation_id: str) -> int:
    """Ties this installation's running PLUS keys to the account, never shortening them. Returns how many."""
    now = now_utc()
    keys = session.exec(select(AccessKey).where(AccessKey.installation_id == installation_id, AccessKey.access_tier == "plus",
                                                AccessKey.revoked_at.is_(None), AccessKey.account_id.is_(None))).all()
    running = [key for key in keys if key.expires_at is None or utc(key.expires_at) > now]
    if not running:
        return 0
    ends = [utc(key.expires_at) for key in running if key.expires_at is not None]
    latest = max(ends) if ends else None
    if latest is not None and (not plus_active(account, now) or utc(account.plus_until) < latest):
        if not account.paid:
            account.paid_at = now
        account.paid, account.plus_until = True, latest
        account.paid_note = account.paid_note or "PLUS de la llave activada en la app"
        session.add(account)
        session.commit()
    for key in running:
        link_key(session, account, key.id)
    return len(running)


def _open_session(session: Session, account: Account, installation_id: str) -> str:
    token = secrets.token_urlsafe(32)
    session.add(AccountSession(account_id=account.id, token_hash=digest(token), installation_id=installation_id, created_at=now_utc()))
    session.commit()
    return token


def _plus_key(session: Session, account: Account, installation_id: str) -> str | None:
    """The account's PLUS key (paid or trial) this PC can use: the one already on it, else one not yet used anywhere."""
    keys = session.exec(select(AccessKey).where(AccessKey.account_id == account.id, AccessKey.access_tier == "plus",
                                                AccessKey.revoked_at.is_(None))).all()
    for wanted in (installation_id, None):
        for key in keys:
            if key.installation_id == wanted and (printable := reveal_key(key)):
                return printable
    return None


def _me(session: Session, account: Account, installation_id: str) -> dict:
    trial = session.get(AccountTrial, account.id)
    left = seconds_left(trial) if trial is not None else 0
    paid = plus_active(account)
    return {"name": account.name, "email": account.email, "language": account.language,
            "plus_active": paid, "plus_until": utc(account.plus_until).isoformat() if account.plus_until else None,
            "trial_seconds_left": 0 if paid else left,
            "plus_key": _plus_key(session, account, installation_id) if (paid or left > 0) and installation_id else None}


def current_account(request: Request, session: Session = Depends(get_session)) -> tuple[Account, AccountSession]:
    token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    row = session.exec(select(AccountSession).where(AccountSession.token_hash == digest(token))).first() if token else None
    account = session.get(Account, row.account_id) if row is not None and row.revoked_at is None else None
    if account is None:
        raise HTTPException(401, "signed_out")
    row.last_seen_at = now_utc()
    session.add(row)
    session.commit()
    return account, row


@router.post("/accounts/register")
def register(req: RegisterRequest, request: Request, background: BackgroundTasks, session: Session = Depends(get_session)) -> dict:
    installation_id = _installation(request)
    if not _allow([f"register:{_address(request)}"], REGISTER_TRIES, REGISTER_WINDOW, time.time()):
        raise HTTPException(429, "too_many")
    try:
        account = create_account(session, email=req.email, name=req.name, password=req.password,
                                 language=req.language if req.language in ("es", "en") else "es")
    except ValueError as exc:
        if str(exc) != "email_taken":
            raise HTTPException(422, str(exc)) from exc
        # An account made by a payment has no password: its owner gets the link to create one, by mail.
        owner = session.exec(select(Account).where(Account.email == normalize_email(req.email))).first()
        if owner is not None and owner.password_hash is None:
            background.add_task(send_password_link, owner.id, public_base(request))
        # Returned, not raised: a raised error would drop the background task.
        return JSONResponse({"detail": "email_taken"}, status_code=409, background=background)
    attach_installation_keys(session, account, installation_id)
    token = _open_session(session, account, installation_id)
    session.refresh(account)
    grant_trial_key(session, account, installation_id, _address(request))
    return {"token": token, "account": _me(session, account, installation_id)}


@router.post("/accounts/login")
def login(req: LoginRequest, request: Request, session: Session = Depends(get_session)) -> dict:
    installation_id = _installation(request)
    try:
        email = normalize_email(req.email)
    except ValueError as exc:
        raise HTTPException(422, "invalid_email") from exc
    if not _allow([f"login:{email}", f"login:{_address(request)}"], LOGIN_TRIES, LOGIN_WINDOW, time.time()):
        raise HTTPException(429, "too_many")
    account = session.exec(select(Account).where(Account.email == email)).first()
    if account is None or not check_password(account, req.password):
        raise HTTPException(401, "bad_credentials")
    attach_installation_keys(session, account, installation_id)
    token = _open_session(session, account, installation_id)
    session.refresh(account)
    grant_trial_key(session, account, installation_id, _address(request))
    return {"token": token, "account": _me(session, account, installation_id)}


@router.get("/accounts/me")
def me(signed=Depends(current_account), session: Session = Depends(get_session)) -> dict:
    # Asking here never starts a trial. One started before trials needed an account belongs to the installation.
    installation_id = signed[1].installation_id
    old = session.get(TrialGrant, installation_id) if installation_id else None
    reply = _me(session, signed[0], installation_id)
    return {**reply, "trial_active": reply["trial_seconds_left"] > 0 or (old is not None and seconds_left(old) > 0)}


@router.post("/accounts/link-installation")
def link_installation(request: Request, signed=Depends(current_account), session: Session = Depends(get_session)) -> dict:
    """After a key is activated while signed in: tie it to the account."""
    account = session.get(Account, signed[0].id)
    linked = attach_installation_keys(session, account, _installation(request))
    session.refresh(account)
    return {"linked": linked, "account": _me(session, account, _installation(request))}


@router.post("/accounts/logout")
def logout(signed=Depends(current_account), session: Session = Depends(get_session)) -> dict:
    row = session.get(AccountSession, signed[1].id)
    row.revoked_at = now_utc()
    session.add(row)
    session.commit()
    return {"ok": True}
