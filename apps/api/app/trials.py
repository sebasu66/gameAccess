"""The free PLUS trial: once per Windows installation, kept by the server.

It is not an activation key and gives no session token, so nothing that costs the server money (accelerated
download) can be reached with it: those routes ask for a PLUS session. The app only unlocks its own PLUS features,
and `/accounts/me` reports it (`trial_active`) so the MCP relay lets a web AI in during the trial.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.exc import IntegrityError
from sqlmodel import Field as SQLField
from sqlmodel import Session, SQLModel

from .access_keys import canonical_installation_id, utc

TRIAL_DAYS = 14


class TrialGrant(SQLModel, table=True):
    # The installation id comes from Windows' MachineGuid, so reinstalling Game Access finds the same row.
    installation_id: str = SQLField(primary_key=True)
    started_at: datetime
    expires_at: datetime
    last_ip: Optional[str] = None


def claim_trial(session: Session, installation_id: str, ip: str = "") -> TrialGrant:
    """The installation's trial, starting it the first time it asks. Asking again never extends it."""
    installation_id = canonical_installation_id(installation_id)
    row = session.get(TrialGrant, installation_id)
    if row is not None:
        return row
    now = datetime.now(timezone.utc)
    row = TrialGrant(installation_id=installation_id, started_at=now, expires_at=now + timedelta(days=TRIAL_DAYS),
                     last_ip=(ip or "")[:64] or None)
    session.add(row)
    try:
        session.commit()
    except IntegrityError:  # two requests at once: the first one wins
        session.rollback()
        return session.get(TrialGrant, installation_id)
    session.refresh(row)
    return row


def seconds_left(row: TrialGrant, now: datetime | None = None) -> int:
    return max(0, int((utc(row.expires_at) - (now or datetime.now(timezone.utc))).total_seconds()))
