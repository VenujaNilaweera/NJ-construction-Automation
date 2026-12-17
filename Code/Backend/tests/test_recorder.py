"""What the recorder saves. The database is replaced by a list: tests never touch MySQL."""
from datetime import timedelta

import pytest

from app.db import audit, records
from app.services.live_state import LiveState
from app.services.recorder import Recorder
from app.sources.aws_shadow import parse_shadow
from tests.test_aws import shadow


@pytest.fixture
def saved(monkeypatch):
    rows = []
    monkeypatch.setattr(records, "last_state", lambda name: None)
    monkeypatch.setattr(records, "can_save_who", lambda: True)
    monkeypatch.setattr(audit, "ready", lambda: True)
    monkeypatch.setattr(audit, "command_saved", lambda *a: False)
    monkeypatch.setattr(audit, "add", lambda kind, action, who, allowed="", device="", at=None: rows.append((kind, action, who, allowed, device)))
    monkeypatch.setattr(records, "save_event", lambda at, kind, name, state, by=None: rows.append((kind, name, state, by) if by else (kind, name, state)))
    monkeypatch.setattr(records, "save_readings", lambda at, meters, site: rows.append(("readings", meters, site)))
    return rows


def plant(source="aws", **changes):
    state = LiveState(source, stale_after_s=20)
    state.update(parse_shadow(shadow(**changes)))
    return type("Plant", (), {"state": state})()


def test_saves_changes_once_and_readings_once_a_minute(saved):
    recorder = Recorder(plant())
    recorder.record()
    assert saved == [("equipment", "Water pump", "On", "Not from an app")]   # the first readings come when the minute is over
    recorder.minute -= timedelta(minutes=1)               # pretend that minute has passed,
    recorder.samples *= 40                                # and was seen for 40 seconds
    recorder.record()
    recorder.record()
    assert len(saved) == 2
    kind, meters, site = saved[1]
    assert [m[0] for m in meters] == ["ceb", "gen", "ac", "solar", "car"] and site[0] == 20


def test_simulation_and_old_data_are_not_saved(saved):
    Recorder(plant("simulation")).record()
    old = plant()
    old.state.stale_after_s = 0
    Recorder(old).record()
    assert saved == []


def test_minute_power_factor_is_kw_over_kva_and_a_failed_save_moves_on(saved, monkeypatch):
    sample = [(400.0, 10.0, 50.0, 10.0, 10.0), (400.0, 30.0, 50.0, 30.0, 15.0)]   # 10 kW of 10 kVA, then 15 of 30
    values = plant().state.snapshot
    Recorder.save_readings("t", [[s] * 5 for s in sample], values)
    assert saved[0][1][0] == ("ceb", 400.0, 20.0, 50.0, 0.625, 12.5)

    recorder = Recorder(plant())
    recorder.record()
    recorder.minute -= timedelta(minutes=1)
    recorder.samples *= 40
    monkeypatch.setattr(records, "save_readings", lambda *a: 1 / 0)
    with pytest.raises(ZeroDivisionError):
        recorder.record()
    recorder.record()   # the next second carries on


def test_saves_who_pressed_and_who_switched(saved):
    document = shadow()
    at = document["metadata"]["reported"]["wc"]["timestamp"]
    document["state"]["reported"]["by_pc"] = {"u": "Venuja", "d": "Phone", "v": 1, "a": 0, "n": "x1"}
    document["metadata"]["reported"]["by_pc"] = {"n": {"timestamp": at - 2}}
    p = plant()
    p.state.update(parse_shadow(document))
    recorder = Recorder(p, type("Accounts", (), {"authorized_by": lambda self, name: "Boss"})())
    recorder.record()
    recorder.record()
    assert saved == [("command", "Water pump ON", "Venuja", "Boss", "Phone"), ("equipment", "Water pump", "On", "Venuja · Phone")]


def test_phone_shut_down_is_saved_once(saved):
    from app.services.login_share import LoginShare
    document = shadow()
    document["state"]["reported"]["app_off"] = {"u": "Guard", "d": "Redmi", "n": "z1"}
    document["metadata"]["reported"]["app_off"] = {"n": {"timestamp": 1000}}
    p = plant()
    p.state.update(parse_shadow(document))
    share = LoginShare(p, None, None)
    share.note_phone_off()
    share.note_phone_off()
    assert saved == [("phone", "Phone app shut down, no alarms on that phone", "Guard", "", "Redmi")]


def test_forced_stop_notes_time_and_last_login(saved, monkeypatch, tmp_path):
    from app.services import server_log
    monkeypatch.setattr(records, "last_server_state", lambda: "Started")
    monkeypatch.setattr(audit, "last_login", lambda: "Venuja")
    server_log.still_alive(tmp_path)
    server_log.started(tmp_path)
    assert any(r[0] == "server" and "FORCE" in r[1] and r[1].endswith("Last login: Venuja") for r in saved)
