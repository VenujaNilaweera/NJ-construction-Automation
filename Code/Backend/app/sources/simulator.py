"""
A simulated plant for development. No hardware and no internet needed.

  * The meter registers step through the four value sets of the LOGO! test program every 5 seconds.
  * Equipment follows a request at once, except the pump: its feedback takes a moment, so the
    UI can show "Starting..." first.
  * `set_pump_trip()` raises or clears the pump trip alarm.
"""
from __future__ import annotations

import threading
import time

from app.sources.base import Command, CommandBy, PlantSnapshot

# The LOGO! test values (x10). One row per register (AM1..AM16), one column per state 00/01/10/11.
LOGO_TEST_VALUES: list[tuple[int, int, int, int]] = [
    (4203, 4150, 3850, 4220),  # AM1  CEB voltage
    (201, 285, 240, 95),       # AM2  CEB current
    (501, 499, 497, 500),      # AM3  CEB frequency
    (9, 8, 8, 10),             # AM4  CEB power factor
    (3979, 3985, 3990, 3970),  # AM5  Generator voltage
    (5, 8, 6, 4),              # AM6  Generator current
    (525, 520, 523, 522),      # AM7  Generator frequency
    (7, 8, 7, 7),              # AM8  Generator power factor
    (4191, 4140, 3845, 4215),  # AM9  AC voltage
    (60, 95, 80, 30),          # AM10 AC current
    (501, 499, 497, 500),      # AM11 AC frequency
    (10, 9, 9, 10),            # AM12 AC power factor
    (4186, 4160, 3855, 4210),  # AM13 Solar voltage
    (106, 140, 25, 8),         # AM14 Solar current
    (501, 499, 497, 500),      # AM15 Solar frequency
    (10, 10, 10, 9),           # AM16 Solar power factor
]

STEP_SECONDS = 5.0       # the LOGO! changes state every 5 s
FEEDBACK_DELAY_S = 1.5   # time for the pump contactor to "pull in"


class SimulatedSource:
    name = "simulation"
    poll_interval_s = 1.0
    stale_after_s = 5.0

    def __init__(self) -> None:
        self._on = {command: False for command in Command}
        self._requested = dict(self._on)
        self._pump_trip = False
        self._pump_changed_at = 0.0
        self._started = time.monotonic()
        self._lock = threading.Lock()

    def read(self) -> PlantSnapshot:
        state = int((time.monotonic() - self._started) // STEP_SECONDS) % 4
        with self._lock:
            if time.monotonic() - self._pump_changed_at >= FEEDBACK_DELAY_S:
                self._on[Command.PUMP] = self._requested[Command.PUMP]
            return PlantSnapshot(
                registers=[row[state] for row in LOGO_TEST_VALUES],
                on=dict(self._on),
                requested=dict(self._requested),
                pump_trip=self._pump_trip,
                latency_ms=2.0,
            )

    def send(self, command: Command, on: bool, by: CommandBy) -> None:
        with self._lock:
            if command is Command.PUMP:
                self._requested[command] = on and not self._pump_trip  # a tripped pump cannot start
                self._pump_changed_at = time.monotonic()
            else:
                self._requested[command] = self._on[command] = on

    def set_pump_trip(self, tripped: bool) -> None:
        """
        INTERLOCK (the real PLC program must do the same): a trip stops the pump AND resets its
        request. Otherwise the pump would restart by itself when the trip clears.
        """
        with self._lock:
            self._pump_trip = tripped
            if tripped:
                self._requested[Command.PUMP] = self._on[Command.PUMP] = False

    def close(self) -> None:
        pass
