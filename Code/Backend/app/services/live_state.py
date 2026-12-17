"""
The latest plant values, kept in memory.

PlantService updates it after every read. The API only reads from here, so the number of open
screens does not change how often AWS or the PLC is asked.

Nothing survives a restart: kWh counts from 0 again. History comes with the MySQL database.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field

from app.domain import alarms
from app.domain.electrical import integrate_energy
from app.domain.levels import TANK_HEIGHT_M
from app.domain.meters import METERS, MeterValues, decode_meter
from app.services.settings_store import AlarmLimits
from app.sources.base import Command, CommandBy, PlantSnapshot, SourceName

# Do not count energy across a longer gap than this: we do not know what happened in between.
MAX_ENERGY_GAP_S = 60


@dataclass(frozen=True)
class MeterLive:
    values: MeterValues
    kwh: float  # energy counted since the backend started
    ok: bool = True  # False: the PLC lost this meter, the values are the last ones it had


@dataclass
class LiveState:
    source: SourceName
    stale_after_s: float
    snapshot: PlantSnapshot | None = None
    received_at: float = 0.0     # monotonic time of the last good read
    read_error: str | None = None  # why the last read failed
    meters: dict[str, MeterLive] = field(default_factory=dict)
    limits: AlarmLimits = field(default_factory=AlarmLimits)
    by: dict[Command, CommandBy] = field(default_factory=dict)  # who sent the last commands
    tank_low: bool = False
    sump_low: bool = False
    solar_missed: int = 0        # PLC messages in a row without a solar meter reading

    def update(self, snapshot: PlantSnapshot) -> None:
        seconds = snapshot.measured_at - self.snapshot.measured_at if self.snapshot else 0.0
        for meter in METERS:
            ok = bool(snapshot.meters_ok >> (meter.first_register // 4) & 1)  # one link bit per register block
            values = decode_meter(meter, snapshot.registers)
            before = self.meters.get(meter.id)
            kwh = before.kwh if before else 0.0
            if ok and before and before.ok and seconds <= MAX_ENERGY_GAP_S:  # nothing is counted over a lost meter
                # abs(): solar is shown negative but its energy still adds up
                kwh = integrate_energy(kwh, abs(before.values.power.kw), abs(values.power.kw), seconds)
            self.meters[meter.id] = MeterLive(values, kwh, ok)
        if self.snapshot is None or snapshot.measured_at != self.snapshot.measured_at:  # a new PLC message
            solar = self.meters["solar"]
            # A lost meter link is its own alarm: it says nothing about the solar plant.
            self.solar_missed = 0 if not solar.ok or solar.values.volts > 0 else self.solar_missed + 1
        self.snapshot = snapshot
        self.by = {**self.by, **snapshot.by}
        self.check_levels()
        self.received_at = time.monotonic()
        self.read_error = None

    def check_levels(self) -> None:
        """Compare the tank and sump with the minimums from Settings."""
        if self.snapshot is None:
            return
        raw_tank, raw_sump = self.snapshot.tank_raw, self.snapshot.sump_raw
        self.tank_low = raw_tank is not None and alarms.is_low(
            alarms.tank_height_m(raw_tank), self.limits.tank_min_m, TANK_HEIGHT_M, self.tank_low)
        self.sump_low = raw_sump is not None and alarms.is_low(
            alarms.sump_percent(raw_sump), self.limits.sump_min_pct, 100, self.sump_low)

    def quick(self, command: Command, on: bool) -> bool:
        """May a timed-out login do this now, because of an alarm? Old values open nothing."""
        return self.online and alarms.quick_action(command, on, self.pump_trip, self.sump_low, self.tank_low)

    @property
    def lost_meters(self) -> list[str]:
        """Names of the meters the PLC cannot reach right now."""
        return [meter.name for meter in METERS if (live := self.meters.get(meter.id)) and not live.ok]

    @property
    def solar_failed(self) -> bool:
        return self.solar_missed >= alarms.SOLAR_MISSED_CYCLES

    @property
    def age_s(self) -> float | None:
        """How old the plant values are now. None before the first read."""
        if self.snapshot is None:
            return None
        return self.snapshot.age_s + time.monotonic() - self.received_at

    @property
    def online(self) -> bool:
        """True while the values are current."""
        return self.age_s is not None and self.age_s <= self.stale_after_s

    @property
    def problem(self) -> str | None:
        """What is wrong, in words for the operator. None when the values are current."""
        if self.online:
            return None
        return self.read_error or "The PLC has stopped sending data"

    def is_on(self, command: Command) -> bool:
        return bool(self.snapshot and self.snapshot.on[command])

    def is_requested(self, command: Command) -> bool | None:
        """None = the source does not know what was requested."""
        return self.snapshot.requested.get(command) if self.snapshot else None

    @property
    def pump_trip(self) -> bool:
        return bool(self.snapshot and self.snapshot.pump_trip)
