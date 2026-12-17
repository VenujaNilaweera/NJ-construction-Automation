"""Health and connection status."""
from __future__ import annotations

import hmac
import os
import socket

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, SecretStr

from app.api.deps import Admin, Logins, Plant
from app.api.schemas import SystemStatus
from app.services import developer, server_log
from app.services.accounts import NOBODY, NotAllowed
from app.sources.simulator import SimulatedSource

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/health")
def health() -> dict[str, str]:
    """The backend is running (says nothing about AWS or the PLC)."""
    return {"status": "ok"}


@router.get("/status")
def status(plant: Plant) -> SystemStatus:
    state = plant.state
    return SystemStatus(
        source=state.source,
        cloudOnline=state.source == "aws" and state.snapshot is not None and state.read_error is None,
        plcOnline=state.online,
        latencyMs=round(state.snapshot.latency_ms) if state.snapshot else None,
        dataAgeS=round(state.age_s) if state.age_s is not None else None,
        problem=state.problem,
        testSend=plant.test_send,
    )


@router.get("/last-commands")
def last_commands(plant: Plant) -> dict[str, dict]:
    """Who switched what last, on any PC or phone."""
    return {c.value: {"user": b.user, "device": b.device, "on": b.on, "alarm": b.alarm, "at": b.at} for c, b in plant.state.by.items()}


@router.post("/simulation/pump-trip", dependencies=[Admin])
async def simulate_pump_trip(tripped: bool, plant: Plant) -> dict[str, bool]:
    """Simulation only: raise or clear the pump trip alarm."""
    if not isinstance(plant.source, SimulatedSource):
        raise HTTPException(409, "Only available in simulation")
    plant.source.set_pump_trip(tripped)
    await plant.read_now()
    return {"tripped": tripped}


class ShutdownIn(BaseModel):
    name: str = ""
    pin: SecretStr = SecretStr("")


@router.post("/app-closed")
async def app_closed(request: Request, x_owner_key: str = Header("")) -> dict:
    """The desktop app that started this server is closing, so the server stops too. Only that app knows the key."""
    key = os.environ.get("NJ_OWNER_KEY", "")
    if not key or not hmac.compare_digest(x_owner_key.encode(), key.encode()):
        raise HTTPException(403, "Only the app that started the server can do this")
    if request.app.state.record:
        server_log.stopped("App closed", socket.gethostname())
    request.app.state.stop()
    return {"stopping": True}


@router.post("/shutdown")
async def shutdown(body: ShutdownIn, logins: Logins, request: Request) -> dict:
    """Stop the server. An admin types name and PIN every time, also when already logged in."""
    who = NOBODY
    if not logins.setup_needed:  # before the first admin exists there is nobody to ask
        if developer.is_developer_name(body.name):
            logins.verify_developer(body.pin.get_secret_value())
            who = developer.NAME
        else:
            who = logins.verify(body.name, body.pin.get_secret_value())
            if not logins.users[who]["admin"]:
                raise NotAllowed("Only an admin can shut down the server")
    if request.app.state.record:
        server_log.stopped(who, socket.gethostname())
    request.app.state.stop()
    return {"stopping": True}
