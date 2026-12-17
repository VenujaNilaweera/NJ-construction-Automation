"""Low tank / sump and solar failure."""
from dataclasses import replace

from app.services.live_state import LiveState
from app.services.settings_store import AlarmLimits
from app.sources.aws_shadow import parse_shadow
from tests.test_aws import shadow

FIRST = parse_shadow(shadow())


def message(number, **changes):
    return replace(FIRST, measured_at=FIRST.measured_at + number * 5, **changes)


def test_low_level_uses_the_minimum_from_settings_and_does_not_flicker():
    state = LiveState("aws", 20, limits=AlarmLimits(tank_min_m=0.6, sump_min_pct=20))
    state.update(message(0, tank_raw=400, sump_raw=800))        # 0.55 m
    assert state.tank_low and not state.sump_low
    state.update(message(1, tank_raw=445, sump_raw=800))        # 0.61 m: just above, stays on
    assert state.tank_low
    state.update(message(2, tank_raw=500, sump_raw=800))        # 0.69 m
    assert not state.tank_low


def test_solar_fails_after_two_messages_without_a_reading():
    dead = FIRST.registers[:12] + [0, 0, 0, 0]
    state = LiveState("aws", 20)
    state.update(message(0))
    state.update(message(1, registers=dead))
    state.update(message(1, registers=dead))                    # the same message read twice counts once
    assert not state.solar_failed
    state.update(message(2, registers=dead))
    assert state.solar_failed
    state.update(message(3))
    assert not state.solar_failed
