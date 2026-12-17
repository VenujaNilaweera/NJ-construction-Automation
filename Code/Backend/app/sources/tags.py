"""
PLC tag map for the direct PLC source: every address the backend uses, in ONE place.

Address format (same as TIA Portal):
    %I0.1  = input  byte 0, bit 1      (field signal into the PLC)
    %Q0.1  = output byte 0, bit 1      (PLC drives a relay / contactor)
    %M0.2  = memory byte 0, bit 2      (internal flag; the backend writes requests here)
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from enum import Enum

from app.sources.base import Command


class Area(str, Enum):
    INPUT = "I"
    OUTPUT = "Q"
    MEMORY = "M"


@dataclass(frozen=True)
class BitTag:
    """One Boolean in the PLC, for example %M0.2."""

    area: Area
    byte: int
    bit: int

    @property
    def address(self) -> str:
        return f"%{self.area.value}{self.byte}.{self.bit}"


def bit(address: str) -> BitTag:
    """Build a BitTag from a TIA-style address like '%M0.2'."""
    match = re.fullmatch(r"%([IQM])(\d+)\.([0-7])", address)
    if not match:
        raise ValueError(f"Not a bit address: {address!r} (expected e.g. %M0.2)")
    return BitTag(Area(match[1]), int(match[2]), int(match[3]))


# Request flags. These are the ONLY bits the backend writes.
REQUEST: dict[Command, BitTag] = {
    Command.PUMP: bit("%M0.2"),
    Command.VALVE: bit("%M0.1"),
    Command.LIGHT_INDOOR: bit("%M0.7"),
    Command.LIGHT_OUTDOOR: bit("%M1.1"),
}

# Confirmed state. Only the pump has a feedback contact; for the others the output is the best we have.
CONFIRMED: dict[Command, BitTag] = {
    Command.PUMP: bit("%I0.1"),
    Command.VALVE: bit("%Q0.0"),
    Command.LIGHT_INDOOR: bit("%Q0.2"),
    Command.LIGHT_OUTDOOR: bit("%Q0.3"),
}

PUMP_TRIP_ALARM = bit("%M0.6")

ALL_BITS: tuple[BitTag, ...] = (*REQUEST.values(), *CONFIRMED.values(), PUMP_TRIP_ALARM)

# Data block AllDataPoints: everything the app needs in one block, the same values the PLC sends to AWS.
# Its layout is the PLC data type typeAllDataPoints in a block with "Optimized block access" switched OFF.
#   byte 0   WaterTotalL  DInt              byte 44  bits .0 PumpRunning .1 ValveOpen .2 IndoorOn .3 OutdoorOn
#   byte 4   TankRaw      DInt                       .4 PumpTrip .5 PumpCmd .6 ValveCmd .7 IndoorCmd
#   byte 8   SumpRaw      DInt              byte 45  bit  .0 OutdoorCmd
#   byte 12  MeterReg     Array[0..15] Int  byte 46  MeterLink    USInt (0..15)
DATA_BLOCK_SIZE = 47

# Data block LOG_Data (used while AllDataPoints is not in the PLC): Reg is Array[0..15] of Int, starting at byte 54.
METER_REG_OFFSET = 54
METER_REG_COUNT = 16
