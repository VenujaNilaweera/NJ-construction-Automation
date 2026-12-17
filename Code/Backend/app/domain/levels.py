"""
Water levels: raw analog value from the PLC to a fill level.

TEMPORARY SCALE: 875 is taken as full for both tanks. Replace FULL_RAW with the real sensor
range when it is known. The low-level alarms use this scale too, so check the minimums once the real range is set.
"""
from __future__ import annotations

FULL_RAW = {"tank": 875, "sump": 875}
TANK_HEIGHT_M = 1.2


def fill_level(raw: int, full_raw: int) -> float:
    """0.0 = empty, 1.0 = full."""
    return min(max(raw / full_raw, 0.0), 1.0)


def level_label(fill: float) -> str:
    if fill >= 0.7:
        return "High level"
    return "Low level" if fill <= 0.2 else "Medium level"
