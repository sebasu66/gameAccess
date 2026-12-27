"""The free PLUS trial: it starts with the player's account, once per account and per Windows installation.

Paying with that account turns it into PLUS (payments.py); nothing else changes. `TrialGrant` marks the installation;
`AccountTrial` is the account's trial.

The trial is a 14-day PLUS key, so the app activates it like any PLUS; the server only tells it apart to prepare one
TorBox transfer at a time (device_access.py). `/accounts/me` reports it (`trial_active`) so the MCP relay lets a web AI in during the trial.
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


class AccountTrial(SQLModel, table=True):
    account_id: int = SQLField(primary_key=True)
    installation_id: str = SQLField(index=True)
    started_at: datetime
    expires_at: datetime
    # The PLUS key this trial is (accounts.grant_trial_key); paying moves that same key's end date.
    key_id: Optional[int] = SQLField(default=None, index=True)


def start_account_trial(session: Session, account_id: int, installation_id: str, ip: str = "") -> AccountTrial:
    """The account's trial, starting it the first time. A PC that already had one gives no extra days."""
    row = session.get(AccountTrial, account_id)
    if row is not None:
        return row
    grant = claim_trial(session, installation_id, ip)
    row = AccountTrial(account_id=account_id, installation_id=grant.installation_id,
                       started_at=grant.started_at, expires_at=grant.expires_at)
    session.add(row)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        return session.get(AccountTrial, account_id)
    session.refresh(row)
    return row


def seconds_left(row: TrialGrant | AccountTrial, now: datetime | None = None) -> int:
    return max(0, int((utc(row.expires_at) - (now or datetime.now(timezone.utc))).total_seconds()))
