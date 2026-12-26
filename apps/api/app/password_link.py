"""The "create your password" link, for an account that has none: someone who paid on Patreon or Mercado Pago before
ever registering (payments.py makes the account). Without it they could neither register (the email is taken) nor sign
in. The link is mailed to that email, so only its owner can set the password.

It is mailed after a payment, and again if the person tries to register with that email. One use, seven days; only the
token's SHA-256 is stored, and the token travels after the "#", so it never reaches a server log.

Settings: GAMEACCESS_RESEND_API_KEY and GAMEACCESS_SUPPORT_FROM (support.py), GAMEACCESS_PUBLIC_URL (or Render's).
"""
from __future__ import annotations

import logging
import os
import secrets
from datetime import datetime, timedelta
from typing import Callable, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from sqlmodel import Field as SQLField
from sqlmodel import Session, SQLModel, select

from .access_keys import digest, utc
from .accounts import Account, hash_password, now_utc
from .api_dependencies import get_session
from .database import engine
from .support import DEFAULT_FROM, RESEND_URL

logger = logging.getLogger("gameaccess.password_link")
router = APIRouter()

LINK_DAYS = 7
# A second request this soon sends nothing: a provider's repeated notices or an impatient retry.
RESEND_AFTER = timedelta(minutes=10)


class PasswordLink(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    account_id: int = SQLField(index=True, foreign_key="account.id")
    token_hash: str = SQLField(index=True, unique=True)
    created_at: datetime
    expires_at: datetime
    used_at: Optional[datetime] = None


class SetPasswordRequest(BaseModel):
    token: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=200)


def _mail_text(link: str) -> str:
    return "\n".join([
        "Para usar Game Access PLUS, creá tu contraseña en este enlace (sirve una vez y vence en 7 días):",
        "To use Game Access PLUS, create your password with this link (works once, expires in 7 days):",
        "", link, "",
        "Después iniciá sesión en la app con este mismo correo.",
        "Then sign in to the app with this same email.",
    ])


def send_password_link(account_id: int, base_url: str, post: Callable[..., httpx.Response] = httpx.post) -> str:
    """Mails the link if the account still has no password.

    Returns "sent", or why not: "no_resend_key", "has_password", "recent" or "send_failed: ..."."""
    key = os.getenv("GAMEACCESS_RESEND_API_KEY", "").strip()
    if not key:
        logger.warning("password_link_not_mailed account=%s reason=no_resend_key", account_id)
        return "no_resend_key"
    with Session(engine) as session:
        account = session.get(Account, account_id)
        if account is None or account.password_hash is not None:
            return "has_password"
        now = now_utc()
        rows = session.exec(select(PasswordLink).where(PasswordLink.account_id == account_id, PasswordLink.used_at.is_(None))).all()
        if any(now - utc(row.created_at) < RESEND_AFTER for row in rows):
            return "recent"
        token = secrets.token_urlsafe(32)
        payload = {"from": os.getenv("GAMEACCESS_SUPPORT_FROM", "").strip() or DEFAULT_FROM, "to": [account.email],
                   "subject": "Game Access: creá tu contraseña / create your password",
                   "text": _mail_text(f"{base_url}/accounts/password#{token}")}
        try:
            response = post(RESEND_URL, json=payload, headers={"Authorization": f"Bearer {key}"}, timeout=15)
        except httpx.HTTPError as exc:
            logger.warning("password_link_not_mailed account=%s error=%s", account_id, type(exc).__name__)
            return f"send_failed: {type(exc).__name__}"
        if response.status_code >= 300:
            logger.warning("password_link_not_mailed account=%s status=%s", account_id, response.status_code)
            return f"send_failed: {response.status_code}"
        # Kept only once mailed, so a failed send can be tried again at once.
        session.add(PasswordLink(account_id=account_id, token_hash=digest(token), created_at=now,
                                 expires_at=now + timedelta(days=LINK_DAYS)))
        session.commit()
    return "sent"


PAGE = """<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Game Access</title>
<style>body{font-family:system-ui,sans-serif;background:#0e1116;color:#eef1f6;display:grid;place-items:center;min-height:100vh;margin:0}
form{width:min(90vw,22rem);display:grid;gap:.75rem}input,button{font:inherit;padding:.75rem;border-radius:.5rem;border:1px solid #39414f}
input{background:#171c24;color:inherit}button{background:#f4791f;border:0;color:#111;font-weight:600;cursor:pointer}</style></head><body>
<form id="f"><h1>Game Access</h1>
<p>Creá tu contraseña (8 caracteres o más).<br>Create your password (8 characters or more).</p>
<input id="p" type="password" minlength="8" maxlength="200" required autocomplete="new-password" placeholder="Contraseña / Password">
<button>Guardar / Save</button><p id="m" role="status"></p></form>
<script>
document.getElementById("f").addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.getElementById("m");
  try {
    const reply = await fetch("password", {method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({token: location.hash.slice(1), password: document.getElementById("p").value})});
    message.textContent = reply.ok
      ? "Listo. Iniciá sesión en la app con tu correo. / Done. Sign in to the app with your email."
      : reply.status === 410
        ? "El enlace venció o ya se usó. Intentá registrarte en la app y te enviamos otro. / The link expired or was used. Try registering in the app and we will send another."
        : "No se pudo guardar. / It could not be saved.";
  } catch { message.textContent = "Sin conexión. / No connection."; }
});
</script></body></html>"""


@router.get("/accounts/password", response_class=HTMLResponse)
def password_page() -> HTMLResponse:
    return HTMLResponse(PAGE, headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})


@router.post("/accounts/password")
def set_password(req: SetPasswordRequest, session: Session = Depends(get_session)) -> dict:
    row = session.exec(select(PasswordLink).where(PasswordLink.token_hash == digest(req.token))).first()
    account = session.get(Account, row.account_id) if row is not None else None
    if account is None or row.used_at is not None or utc(row.expires_at) <= now_utc() or account.password_hash is not None:
        raise HTTPException(410, "link_expired")
    try:
        account.password_hash = hash_password(req.password)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    row.used_at = now_utc()
    session.add(account)
    session.add(row)
    session.commit()
    return {"ok": True}
