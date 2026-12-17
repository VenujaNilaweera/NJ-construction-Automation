"""When the PLC loses a meter (reported.mb), its old values are not shown, counted or saved."""
from app.api.routes.energy import list_meters
from app.db import records
from app.services.live_state import LiveState
from app.services.recorder import Recorder
from app.sources.aws_shadow import parse_shadow
from tests.test_aws import shadow


def state_with(**changes):
    state = LiveState("aws", 20.0)
    state.update(parse_shadow(shadow(**changes)))
    return state


def test_without_the_bits_every_meter_is_good():
    assert parse_shadow(shadow()).meters_ok == 15 and state_with().lost_meters == []


def test_a_lost_meter_shows_no_values():
    state = state_with(mb=0b1110)   # CEB lost
    assert state.lost_meters == ["CEB"]
    plant = type("P", (), {"state": state})()
    totals = type("T", (), {"energy": lambda self: None})()
    ceb, gen = list_meters(plant, totals)[:2]
    assert ceb.lost and ceb.kw == ceb.v and ceb.v != "422.0" and not gen.lost


def test_all_lost_is_not_a_solar_failure():
    state = state_with(mb=0)
    assert len(state.lost_meters) == 5 and not state.solar_failed


def test_a_lost_meter_is_not_saved(monkeypatch):
    saved = []
    monkeypatch.setattr(records, "save_readings", lambda at, meters, site: saved.append([m[0] for m in meters]))
    good = (415.0, 9.0, 50.0, 6.0, 5.0)
    samples = [[None, good, good, good, good]] * 40
    Recorder.save_readings(None, samples, parse_shadow(shadow()))
    assert saved and "ceb" not in saved[0] and len(saved[0]) == 4


def test_the_car_charger_shows_the_ac_block_for_now():
    state = state_with()
    assert state.meters["car"].values.volts == state.meters["ac"].values.volts and state.meters["car"].ok
    assert state_with(mb=0b1011).lost_meters == ["AC", "Car Charger"]   # they share one link bit
