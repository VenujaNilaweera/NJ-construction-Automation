"""Water screen: pump, garden valve, tank, sump and water meter."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from app.api.deps import DbTotals, Logins, Plant, Token, note, send_command
from app.api.format import NOT_AVAILABLE, fmt
from app.api.schemas import (AutoBody, PumpCommand, SkipBody, TimerBody, PumpState, SumpState, TankState, ValveCommand, ValveState,
                             WaterMeterState, WaterSnapshot)
from app.domain.levels import FULL_RAW, TANK_HEIGHT_M, fill_level, level_label
from app.services.live_state import LiveState
from app.services.water_timers import BadTimer, DEVICES, WaterTimers
from app.sources.base import Command

router = APIRouter(prefix="/api/water", tags=["water"])

NOT_CONNECTED = "Not connected"


def label_of(fill: float, low: bool) -> str:
    """"Low level" exactly when the low-level alarm is on."""
    if low:
        return "Low level"
    return "High level" if level_label(fill) == "High level" else "Medium level"


def build_tank(raw: int | None, low: bool = False) -> TankState:
    if raw is None:
        return TankState(levelM=None, capacityM=TANK_HEIGHT_M, label=NOT_CONNECTED)
    fill = fill_level(raw, FULL_RAW["tank"])
    return TankState(levelM=round(fill * TANK_HEIGHT_M, 2), capacityM=TANK_HEIGHT_M, label=label_of(fill, low))


def build_sump(raw: int | None, low: bool = False) -> SumpState:
    if raw is None:
        return SumpState(label=NOT_CONNECTED, ok=None, fill=None)
    fill = fill_level(raw, FULL_RAW["sump"])
    return SumpState(label=label_of(fill, low), ok=not low, fill=round(fill, 2))


def build_meter(live: int | None, used: dict) -> WaterMeterState:
    """TODAY is the PLC counter's own number, as it is (reset it at midnight and it is today's water).
    Yesterday, the month and the cumulative are the litres counted, so a reset or a running total is never counted twice;
    the part counted since the last saved minute is added on."""
    saved = used.get("counter")
    counter = live if live is not None else saved
    new = 0 if live is None or saved is None else live - saved if live >= saved else live
    month, cumulative = used.get("month"), used.get("cumulative")
    return WaterMeterState(cumulativeL=fmt(None if cumulative is None else cumulative + new),
                           monthL=fmt(None if month is None else month + new),
                           todayL=fmt(counter), yesterdayL=fmt(used.get("yesterday")))


def build_snapshot(state: LiveState, used: dict | None = None, timers: WaterTimers | None = None) -> WaterSnapshot:
    values = state.snapshot
    used = used or {}
    return WaterSnapshot(
        tank=build_tank(values and values.tank_raw, state.tank_low),
        sump=build_sump(values and values.sump_raw, state.sump_low),
        pump=PumpState(
            running=state.is_on(Command.PUMP),
            tripAlarm=state.pump_trip,
            commandOn=state.is_requested(Command.PUMP),
            scheduleEnabled=bool(timers and timers.devices["pump"]["auto"] and any(t["on"] for t in timers.devices["pump"]["timers"])),
            scheduleNext=timers.describe_next("pump") if timers else None,
            scheduleAuto=timers.devices["pump"]["auto"] if timers else True,
            scheduleCount=len(timers.devices["pump"]["timers"]) if timers else 0,
        ),
        valve=ValveState(
            open=state.is_on(Command.VALVE),
            commandOpen=state.is_requested(Command.VALVE),
            scheduleEnabled=bool(timers and timers.devices["valve"]["auto"] and any(t["on"] for t in timers.devices["valve"]["timers"])),
            scheduleNext=timers.describe_next("valve") if timers else None,
            scheduleAuto=timers.devices["valve"]["auto"] if timers else True,
            scheduleCount=len(timers.devices["valve"]["timers"]) if timers else 0,
        ),
        # Month, today and yesterday come from the database (None = nothing recorded).
        meter=build_meter(values and values.water_total_l, used),
    )


@router.get("/state")
def water_state(plant: Plant, totals: DbTotals, request: Request) -> WaterSnapshot:
    return build_snapshot(plant.state, totals.water(), request.app.state.timers)


@router.post("/pump")
async def command_pump(body: PumpCommand, plant: Plant, totals: DbTotals, logins: Logins, token: Token, request: Request) -> WaterSnapshot:
    """Request pump on/off. `commandOn` changes at once; `running` follows the feedback."""
    await send_command(plant, logins, token, Command.PUMP, body.on)
    return build_snapshot(plant.state, totals.water(), request.app.state.timers)


@router.post("/valve")
async def command_valve(body: ValveCommand, plant: Plant, totals: DbTotals, logins: Logins, token: Token, request: Request) -> WaterSnapshot:
    await send_command(plant, logins, token, Command.VALVE, body.open)
    return build_snapshot(plant.state, totals.water(), request.app.state.timers)


# ---- Timers: automatic on/off ------------------------------------------------------------------
def _timers(request: Request) -> WaterTimers:
    return request.app.state.timers


def _control(logins: Logins, token: Token, device: str) -> str:
    """Changing a timer is controlling the equipment: the same login and control right as the switch."""
    if device not in DEVICES:
        raise HTTPException(404, "Unknown device")
    return logins.operator(token, item=device).name


def _days(days: list[int]) -> str:
    return ", ".join(("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")[d] for d in sorted(set(days)) if 0 <= d < 7)


def _guard(job):
    try:
        return job()
    except BadTimer as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/schedule")
def get_schedule(request: Request) -> dict:
    timers = _timers(request)
    return {device: timers.view(device) for device in DEVICES}


@router.put("/schedule/{device}/auto")
def set_auto(device: str, body: AutoBody, request: Request, logins: Logins, token: Token) -> dict:
    _control(logins, token, device)
    timers = _timers(request)
    _guard(lambda: timers.set_auto(device, body.auto))
    note(logins, token, "command", f"{device.capitalize()} timers {'Auto' if body.auto else 'Off'}")
    return timers.view(device)


@router.put("/schedule/{device}/skip")
def set_skip(device: str, body: SkipBody, request: Request, logins: Logins, token: Token) -> dict:
    _control(logins, token, device)
    timers = _timers(request)
    _guard(lambda: timers.skip_today(device, body.skip))
    note(logins, token, "command", f"{device.capitalize()} timers: {'skip' if body.skip else 'do not skip'} today")
    return timers.view(device)


@router.post("/schedule/{device}/timers")
def add_timer(device: str, body: TimerBody, request: Request, logins: Logins, token: Token) -> dict:
    _control(logins, token, device)
    timers = _timers(request)
    _guard(lambda: timers.add(device, body.start, body.end, body.days, body.on))
    note(logins, token, "command", f"{device.capitalize()} timer added: {body.start} to {body.end}, {_days(body.days)}")
    return timers.view(device)


@router.put("/schedule/{device}/timers/{timer_id}")
def change_timer(device: str, timer_id: str, body: TimerBody, request: Request, logins: Logins, token: Token) -> dict:
    _control(logins, token, device)
    timers = _timers(request)
    _guard(lambda: timers.update(device, timer_id, body.start, body.end, body.days, body.on))
    note(logins, token, "command", f"{device.capitalize()} timer changed: {body.start} to {body.end}, {_days(body.days)}, {'on' if body.on else 'off'}")
    return timers.view(device)


@router.delete("/schedule/{device}/timers/{timer_id}")
def delete_timer(device: str, timer_id: str, request: Request, logins: Logins, token: Token) -> dict:
    _control(logins, token, device)
    timers = _timers(request)
    _guard(lambda: timers.remove(device, timer_id))
    note(logins, token, "command", f"{device.capitalize()} timer removed")
    return timers.view(device)
