"""
API response and request shapes.

These mirror `UI/src/lib/types.ts` field for field (camelCase names, same meaning), so the UI can
use the replies without a mapper. If types.ts changes, change this file to match.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, SecretStr

from app.services.settings_store import SignIn
from app.sources.base import SourceName


# ---- Energy (types.ts: MeterReading) -----------------------------------------------------------
class MeterReading(BaseModel):
    """Values are display strings, already formatted, exactly like the UI's sample data."""

    id: str
    name: str
    kind: Literal["ceb", "generator", "ac", "solar", "car"]
    kw: str
    v: str
    a: str
    hz: str
    pf: str
    kva: str
    kwh: str
    lost: bool = False  # the PLC cannot reach this meter: no live values


class MeterNumbers(BaseModel):
    """The same meter as plain numbers, for charts, tests and the cloud later."""

    id: str
    volts: float
    amps: float
    hz: float
    powerFactor: float
    kw: float
    kva: float
    kvar: float
    kwh: float = Field(description="Energy counted since the backend started")


# ---- Water (types.ts: WaterSnapshot) -----------------------------------------------------------
class TankState(BaseModel):
    levelM: float | None  # None = not measured
    capacityM: float
    label: str


class SumpState(BaseModel):
    label: str
    ok: bool | None       # None = not known
    fill: float | None    # 0 = empty, 1 = full, None = not measured


class PumpState(BaseModel):
    running: bool         # CONFIRMED by the contactor feedback
    tripAlarm: bool
    commandOn: bool | None  # what was requested, None = not known
    scheduleEnabled: bool
    scheduleNext: str | None = None   # "on tomorrow 06:00"; None = nothing planned
    scheduleAuto: bool = True         # the Auto switch of the timers (they run only while it is on)
    scheduleCount: int = 0            # how many times are set; with none the switch is off and greyed out


class ValveState(BaseModel):
    open: bool            # the valve output (no limit switch yet)
    commandOpen: bool | None
    scheduleEnabled: bool
    scheduleNext: str | None = None   # "on tomorrow 06:00"; None = nothing planned
    scheduleAuto: bool = True         # the Auto switch of the timers (they run only while it is on)
    scheduleCount: int = 0            # how many times are set; with none the switch is off and greyed out


class WaterMeterState(BaseModel):
    cumulativeL: str
    monthL: str
    todayL: str
    yesterdayL: str


class WaterSnapshot(BaseModel):
    tank: TankState
    sump: SumpState
    pump: PumpState
    valve: ValveState
    meter: WaterMeterState


class PumpCommand(BaseModel):
    on: bool


class ValveCommand(BaseModel):
    open: bool


# ---- Lights (types.ts: LightItem) --------------------------------------------------------------
class LightItem(BaseModel):
    id: str
    name: str
    on: bool                      # CONFIRMED state
    commanded: bool | None = None  # only present while a command is still in flight
    level: int = 100
    readOnly: bool = False         # the request is not known, so it cannot be switched from here


class LightCommand(BaseModel):
    on: bool


# ---- Alarms (types.ts: AlarmItem) --------------------------------------------------------------
class AlarmItem(BaseModel):
    id: str
    kind: Literal["sump", "tank", "pump", "solar", "temp"]
    name: str
    source: str
    active: bool


class LockTimeBody(BaseModel):
    minutes: int = Field(ge=0, le=24 * 60)    # 0 = a login stays until the user logs out


class AlarmLimitsBody(BaseModel):
    tankMinM: float = Field(ge=0, le=1.2)     # overhead tank, metres
    sumpMinPct: float = Field(ge=0, le=100)   # sump, percent full


# ---- System (types.ts: SystemStatus) -----------------------------------------------------------
class SystemStatus(BaseModel):
    source: SourceName
    cloudOnline: bool          # AWS answered the last read (always False for the other sources)
    plcOnline: bool            # the plant values are current
    latencyMs: int | None      # duration of the last read
    dataAgeS: int | None       # how old the plant values are
    problem: str | None        # what is wrong, None when all is well
    testSend: bool = False   # developer test: commands are sent although the PLC is offline


# ---- Settings (types.ts: AppSettings) ----------------------------------------------------------
class SettingsIn(BaseModel):
    source: SourceName
    thingName: str
    signIn: SignIn
    endpoint: str = ""
    certificateFolder: str = ""
    region: str = ""
    accessKeyId: str = ""                        # empty = keep the saved keys
    secretAccessKey: SecretStr = SecretStr("")   # never logged, never sent back


class SettingsOut(BaseModel):
    source: SourceName
    thingName: str
    signIn: SignIn
    endpoint: str
    certificateFolder: str
    region: str
    savedKeyId: str | None     # 'AKIA…WXYZ', None = no keys saved


class ConnectionTest(BaseModel):
    ok: bool
    message: str


# ---- Water timers (types.ts: WaterTimer, DeviceSchedule) ----------------------------------------
class TimerBody(BaseModel):
    start: str
    end: str
    days: list[int]
    on: bool = True


class AutoBody(BaseModel):
    auto: bool


class SkipBody(BaseModel):
    skip: bool
