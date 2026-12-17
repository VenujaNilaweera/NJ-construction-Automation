"""
The contract every data source follows.

A source delivers the current plant values and, if it can, sends commands. There are three:

    AwsShadowSource   the AWS IoT device shadow the PLC publishes to   (aws_shadow.py)
    PlcSource         the S7-1200 directly over the site network       (plc.py)
    SimulatedSource   no hardware, replays the LOGO! test values       (simulator.py)

The rest of the backend only knows `PlantSource` and `PlantSnapshot`, so it does not matter
where the values come from.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Literal, Protocol

SourceName = Literal["aws", "plc", "simulation"]


class Command(str, Enum):
    """Equipment an operator can switch on or off."""

    PUMP = "pump"
    VALVE = "valve"
    LIGHT_INDOOR = "light_indoor"
    LIGHT_OUTDOOR = "light_outdoor"


@dataclass(frozen=True)
class CommandBy:
    """Who sent the last command for one piece of equipment."""

    user: str
    device: str
    on: bool
    alarm: bool = False   # allowed without PIN because of an alarm
    id: str = ""          # different for every command
    at: float = field(default_factory=time.time)  # unix time


@dataclass(frozen=True)
class PlantSnapshot:
    """The current plant values from one read."""

    registers: list[int]          # 16 meter registers: V, A, Hz, PF (x10) for CEB, generator, AC, solar
    on: dict[Command, bool]       # CONFIRMED state of each piece of equipment
    requested: dict[Command, bool]  # state last requested; a command is missing when the source does not know it
    pump_trip: bool
    meters_ok: int = 15           # bit 0 CEB, 1 generator, 2 AC, 3 solar: the PLC reaches that meter (reported.mb)
    water_total_l: int | None = None  # None = this source does not have the value
    tank_raw: int | None = None
    sump_raw: int | None = None
    latency_ms: float = 0.0       # how long the read took
    measured_at: float = field(default_factory=time.time)  # unix time the PLC produced the values
    age_s: float = 0.0            # how old the values already were when we read them
    by: dict[Command, CommandBy] = field(default_factory=dict)  # only AWS knows who used the phones
    phone_off: CommandBy | None = None  # the last phone where someone chose "Shut down app"
    logins: str | None = None     # the encrypted login list for the phones (services/login_share.py)


class SourceError(RuntimeError):
    """The source cannot be read or written. The message is shown to the operator."""


class CommandNotSupported(RuntimeError):
    """This source can only read."""


class PlantSource(Protocol):
    name: SourceName
    poll_interval_s: float   # how often to read
    stale_after_s: float     # values older than this mean the PLC is offline

    def read(self) -> PlantSnapshot: ...
    def send(self, command: Command, on: bool, by: CommandBy) -> None: ...
    def close(self) -> None: ...
