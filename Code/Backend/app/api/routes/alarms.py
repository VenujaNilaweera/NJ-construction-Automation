"""Alarms. Each alarm follows its equipment signal: it raises and clears with the PLC, no manual reset."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import DbTotals, Plant
from app.api.schemas import AlarmItem
from app.db import queries

router = APIRouter(prefix="/api/alarms", tags=["alarms"])


@router.get("", response_model=list[AlarmItem])
def list_alarms(plant: Plant) -> list[AlarmItem]:
    return [
        # The PLC reports a pump trip.
        AlarmItem(id="pump", kind="pump", name="Water Pump Trip Alarm", source="Water pump · motor trip",
                  active=plant.state.pump_trip),
        # Worked out by the backend (app/domain/alarms.py).
        AlarmItem(id="sump", kind="sump", name="Water Sump Low Level Alarm", source="Water sump · low level",
                  active=plant.state.sump_low),
        AlarmItem(id="tank", kind="tank", name="Overhead Tank Low Level Alarm", source="Overhead tank · low level",
                  active=plant.state.tank_low),
        AlarmItem(id="solar", kind="solar", name="Solar Failure Alarm", source="Solar meter · no reading",
                  active=plant.state.solar_failed),
        # Not wired yet: always inactive until the sensor exists.
        AlarmItem(id="temp", kind="temp", name="Server Room Temperature Alarm", source="Server room · temperature", active=False),
    ]


@router.get("/log")
def alarm_log(totals: DbTotals) -> list[dict]:
    """Newest first (UI AlarmLogEntry)."""
    if not totals.enabled:
        return []
    return [{"id": str(r["id"]), "name": r["name"], "state": r["state"], "when": f"{r['happened_at']:%d %b · %H:%M}"}
            for r in queries.alarm_log()]
