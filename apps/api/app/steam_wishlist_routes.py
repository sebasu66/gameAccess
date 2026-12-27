"""A Steam account's wishlist (the games it is waiting for), through Valve's public wishlist service.

The service needs no key for a public profile; a private one answers with nothing, which is reported apart. Answers are
cached per SteamID for an hour and each address is limited, like `/steam/owned-games` (steam_owned_routes.py).
Steam's "followed" games have no public API, so only the wishlist can be read."""
from __future__ import annotations

import re
import threading
import time
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

router = APIRouter(prefix="/steam", tags=["steam-wishlist"])
WISHLIST_URL = "https://api.steampowered.com/IWishlistService/GetWishlist/v1/"
STEAM_ID = re.compile(r"^7656119\d{10}$")
CACHE_SECONDS = 3600
REQUESTS_PER_HOUR = 30

_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_requests: dict[str, list[float]] = {}
_lock = threading.Lock()


class WishlistRequest(BaseModel):
    steam_id: str


def _allow(address: str, now: float) -> bool:
    with _lock:
        recent = [t for t in _requests.get(address, []) if now - t < 3600]
        if len(recent) >= REQUESTS_PER_HOUR:
            _requests[address] = recent
            return False
        _requests[address] = [*recent, now]
        return True


@router.post("/wishlist")
def wishlist(payload: WishlistRequest, request: Request) -> dict:
    steam_id = payload.steam_id.strip()
    if not STEAM_ID.match(steam_id):
        raise HTTPException(status_code=422, detail="invalid_steam_id")
    now = time.time()
    with _lock:
        cached = _cache.get(steam_id)
    if cached and now - cached[0] < CACHE_SECONDS:
        return cached[1]
    if not _allow(request.client.host if request.client else "", now):
        raise HTTPException(status_code=429, detail="too_many_requests")
    try:
        with httpx.Client(timeout=12.0, headers={"User-Agent": "gameAccess wishlist"}) as client:
            response = client.get(WISHLIST_URL, params={"steamid": steam_id})
            response.raise_for_status()
            items = (response.json().get("response") or {}).get("items") or []
    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(status_code=502, detail=type(error).__name__) from None
    app_ids = [int(item["appid"]) for item in items if str(item.get("appid", "")).isdigit()]
    # An empty list cannot be told from a private wishlist: the app says so to the player.
    result = {"app_ids": app_ids, "empty": not app_ids}
    with _lock:
        _cache[steam_id] = (now, result)
    return result
