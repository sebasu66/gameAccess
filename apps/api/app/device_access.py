"""Server acceleration for players without a paid PLUS session.

The trial is a PLUS key like any other (accounts.grant_trial_key). The free plan needs no account or key, so its
installation gets its own token from `/activation/trial`. What each may reach is decided here on every call:

- "plus": paid PLUS; everything.
- "trial": PLUS, with one transfer being prepared (TorBox) at a time.
- "free": only what ViKiNG already holds complete; nothing is asked to TorBox.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Request
from sqlmodel import Field as SQLField
from sqlmodel import Session, SQLModel, select

from .access_keys import AccessKey, canonical_installation_id, digest, utc
from .accounts import Account, plus_active
from .access_overrides import CourtesySession, courtesy_access_tier
from .access_service import _activation_for_request
from .trials import AccountTrial, TrialGrant, seconds_left

SESSION_DAYS = 30


class DeviceSession(SQLModel, table=True):
    session_hash: str = SQLField(primary_key=True)
    installation_id: str = SQLField(index=True)
    expires_at: datetime


def issue_device_session(session: Session, installation_id: str) -> str:
    """A new token for this installation. Earlier ones keep working until they expire: a running download has one."""
    installation_id = canonical_installation_id(installation_id)
    now = datetime.now(timezone.utc)
    for old in session.exec(select(DeviceSession).where(DeviceSession.installation_id == installation_id)).all():
        if utc(old.expires_at) <= now:
            session.delete(old)
    token = secrets.token_urlsafe(32)
    session.add(DeviceSession(session_hash=digest(token), installation_id=installation_id,
                              expires_at=now + timedelta(days=SESSION_DAYS)))
    session.commit()
    return token


def _is_unpaid_trial_key(session: Session, key) -> bool:
    if not isinstance(key, AccessKey) or key.account_id is None:
        return False
    trial = session.get(AccountTrial, key.account_id)
    account = session.get(Account, key.account_id)
    return trial is not None and trial.key_id == key.id and account is not None and not plus_active(account)


def download_access(request: Request, session: Session) -> Optional[tuple[str, str]]:
    """(installation, level) of the request, or None when its token is not valid for that installation."""
    try:
        installation_id = canonical_installation_id(request.headers.get("X-GameAccess-Installation", ""))
    except ValueError:
        return None
    paid = _activation_for_request(request, session)
    if paid is not None:
        tier = courtesy_access_tier(paid) if isinstance(paid, CourtesySession) else paid.access_tier
        if tier != "plus":
            return installation_id, "free"
        return installation_id, "trial" if _is_unpaid_trial_key(session, paid) else "plus"
    auth = request.headers.get("Authorization", "")
    token = auth[7:].strip() if auth.startswith("Bearer ") else ""
    if not token or len(token) > 200:
        return None
    device = session.get(DeviceSession, digest(token))
    if device is None or device.installation_id != installation_id or utc(device.expires_at) <= datetime.now(timezone.utc):
        return None
    # Only trials started before they needed an account are found here.
    trial = session.get(TrialGrant, installation_id)
    return installation_id, "trial" if trial is not None and seconds_left(trial) > 0 else "free"
