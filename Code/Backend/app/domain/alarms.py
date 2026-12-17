"""
The alarms the backend works out itself. (The pump trip comes ready from the PLC.)

    Tank / sump low   the level is below the minimum chosen on the Settings screen
    Solar failure     the solar meter gave no reading in 2 PLC messages in a row
"""
from __future__ import annotations

from app.domain.levels import FULL_RAW, TANK_HEIGHT_M, fill_level
from app.sources.base import Command

# A low-level alarm clears a little above the minimum, so a rippling surface cannot switch it on and off.
CLEAR_MARGIN = 0.02            # of full scale
SOLAR_MISSED_CYCLES = 2


def quick_action(command: Command, on: bool, trip: bool, sump_low: bool, tank_low: bool) -> bool:
    """During an alarm a timed-out login may act without the PIN, when the action answers the alarm:
        any water alarm   stop the pump, close the valve
        tank low          also start the pump, but not while it is tripped (someone may be working on
                          the motor) and not with a low sump (it would run dry)
    """
    if not (trip or sump_low or tank_low):
        return False
    if not on:
        return command in (Command.PUMP, Command.VALVE)
    return command is Command.PUMP and tank_low and not trip and not sump_low


def tank_height_m(raw: int) -> float:
    return fill_level(raw, FULL_RAW["tank"]) * TANK_HEIGHT_M


def sump_percent(raw: int) -> float:
    return fill_level(raw, FULL_RAW["sump"]) * 100


def is_low(level: float, minimum: float, full: float, was_low: bool) -> bool:
    return level < (minimum + CLEAR_MARGIN * full if was_low and minimum > 0 else minimum)
