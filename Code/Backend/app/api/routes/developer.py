"""High-level tools for the developer login only (services/developer.py). Every call needs that login."""
from __future__ import annotations

import asyncio
import platform
import sys

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.api.deps import Developer, Logins, Plant, Store, Token, note
from app.config import BACKEND_DIR
from app.db import queries
from app.services.plant import create_source
from app.services.settings_store import AppSettings

router = APIRouter(prefix="/api/developer", tags=["developer"], dependencies=[Developer])


@router.get("/info")
def info(request: Request, store: Store, logins: Logins, plant: Plant) -> dict:
    """Where things are and what is running: read only."""
    saved = store.load()
    return {"dataFolder": str(request.app.state.config.data_dir), "backendFolder": str(BACKEND_DIR), "source": saved.source,
            "thingName": saved.thing_name, "recording": bool(request.app.state.record), "users": len(logins.users),
            "loginFileDamaged": logins.damaged, "python": sys.version.split()[0], "system": platform.platform(),
            "plantReading": plant.state.source}


@router.post("/reset-connection")
async def reset_connection(request: Request, store: Store, plant: Plant, logins: Logins, token: Token) -> dict:
    """Forget the saved connection and AWS keys: the app asks for the connection again, as on the first start."""
    await asyncio.to_thread(store.delete_keys)
    store.save(AppSettings())
    await plant.switch(await asyncio.to_thread(create_source, AppSettings(), None, request.app.state.config))
    note(logins, token, "settings", "Developer: reset the connection")
    return {"ok": True}


@router.post("/reset-logins")
def reset_logins(logins: Logins, token: Token) -> dict:
    """Delete every user. The first admin is created again in the app. The developer stays logged in."""
    note(logins, token, "user", "Developer: reset all logins")
    logins.reset_now()
    return {"ok": True}


@router.post("/restart")
def restart(request: Request, logins: Logins, token: Token) -> dict:
    """Stop the server; run_backend.bat starts it again after a few seconds."""
    note(logins, token, "server", "Developer: restart the server")
    request.app.state.restart()
    return {"restarting": True}


@router.post("/reset-water")
async def reset_water(request: Request, logins: Logins, token: Token) -> dict:
    """Delete the saved daily water totals before today (so cumulative, month and yesterday start again).
    Today's litres come straight from the PLC and are kept."""
    try:
        days = await asyncio.to_thread(queries.reset_water_history)
    except LookupError as exc:
        raise HTTPException(409, str(exc)) from exc
    request.app.state.totals.clear()
    note(logins, token, "settings", f"Developer: reset the water meter history ({days} days)")
    return {"days": days}


class TestSendBody(BaseModel):
    on: bool


@router.post("/test-send")
async def test_send(body: TestSendBody, request: Request, plant: Plant, logins: Logins, token: Token) -> dict:
    """Testing with another device on the shadow (for example an ESP32): let the developer send while the PLC is offline."""
    if body.on and plant.source.name != "aws":
        raise HTTPException(409, "This test works with the AWS cloud connection only")
    await plant.set_test_send(body.on)
    note(logins, token, "settings", f"Developer: sending while the PLC is offline {'ON (1 hour)' if body.on else 'OFF'}")
    return {"on": plant.test_send}
