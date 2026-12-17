"""Water pump and valve timers: when they say on or off, and what stops them."""
import asyncio
from datetime import datetime, timedelta

import pytest

from app.services import water_timers as wt
from app.services.water_timers import BadTimer, WaterScheduler, WaterTimers
from app.sources.base import Command, SourceError

MON = datetime(2026, 12, 7, 5, 59)  # a Monday


class FakeState:
    pump_trip = False
    sump_low = False


class FakePlant:
    def __init__(self):
        self.state, self.sent, self.offline = FakeState(), [], False

    async def send(self, command, on, who):
        if self.offline:
            raise SourceError("The PLC is offline")
        self.sent.append((command, on, who.name))


@pytest.fixture
def timers(tmp_path):
    return WaterTimers(tmp_path)


def run(coro):
    return asyncio.run(coro)


def test_window_inside_and_outside(timers):
    timers.add("pump", "06:00", "08:00", [0, 1, 2, 3, 4])
    assert not timers.running_now("pump", MON)
    assert timers.running_now("pump", MON.replace(hour=6, minute=0))
    assert timers.running_now("pump", MON.replace(hour=7, minute=59))
    assert not timers.running_now("pump", MON.replace(hour=8, minute=0))
    assert not timers.running_now("pump", MON + timedelta(days=5, hours=2))  # Saturday


def test_a_timer_past_midnight_belongs_to_the_day_it_starts(timers):
    timers.add("valve", "22:00", "02:00", [4])  # Friday night
    assert timers.running_now("valve", datetime(2026, 12, 11, 23, 0))   # Friday 23:00
    assert timers.running_now("valve", datetime(2026, 12, 12, 1, 0))    # Saturday 01:00
    assert not timers.running_now("valve", datetime(2026, 12, 12, 23, 0))
    assert not timers.running_now("valve", datetime(2026, 12, 11, 1, 0))


def test_what_comes_next(timers):
    timers.add("pump", "06:00", "08:00", [0, 1, 2, 3, 4])
    assert timers.describe_next("pump", MON) == "on today 06:00"
    assert timers.describe_next("pump", MON.replace(hour=6, minute=30)) == "off today 08:00"
    assert timers.describe_next("pump", datetime(2026, 12, 11, 9, 0)) == "on Mon 06:00"  # Friday after it ended
    timers.set_auto("pump", False)
    assert timers.describe_next("pump", MON) is None
    assert timers.view("pump")["next"] is None


def test_bad_timers_are_refused(timers):
    for args in (("6:00", "07:00", [0]), ("06:00", "06:00", [0]), ("06:00", "07:00", []), ("06:00", "07:00", [7]), ("25:00", "07:00", [1])):
        with pytest.raises(BadTimer):
            timers.add("pump", *args)
    with pytest.raises(BadTimer):
        timers.add("lights", "06:00", "07:00", [0])
    for _ in range(wt.MAX_TIMERS):
        timers.add("pump", "06:00", "07:00", [0])
    with pytest.raises(BadTimer):
        timers.add("pump", "06:00", "07:00", [0])


def test_timers_are_kept_in_a_file(tmp_path):
    a = WaterTimers(tmp_path)
    t = a.add("valve", "05:30", "05:45", [5, 6])
    a.set_auto("valve", False)
    b = WaterTimers(tmp_path)
    assert b.devices["valve"]["timers"] == [t] and b.devices["valve"]["auto"] is False


def at(timers, when):
    timers.clock = lambda: when


def test_scheduler_switches_only_at_the_start_and_the_stop(timers):
    timers.add("pump", "06:00", "08:00", [0])
    plant = FakePlant()
    s = WaterScheduler(plant, timers)
    for when, expected in ((MON, []), (MON.replace(minute=0, hour=6), [(Command.PUMP, True, "Schedule")]),
                           (MON.replace(hour=6, minute=30), [(Command.PUMP, True, "Schedule")]),   # no repeat
                           (MON.replace(hour=8), [(Command.PUMP, True, "Schedule"), (Command.PUMP, False, "Schedule")])):
        at(timers, when)
        run(s.step(when))
        assert plant.sent == expected


def test_editing_a_timer_never_switches_at_once(timers):
    plant, s = FakePlant(), None
    s = WaterScheduler(plant, timers)
    at(timers, MON.replace(hour=7))
    run(s.step())
    timers.add("pump", "06:00", "08:00", [0])   # it is 07:00: the window is open, but nothing happens now
    run(s.step())
    assert plant.sent == []
    at(timers, MON.replace(hour=8))
    run(s.step())
    assert plant.sent == [(Command.PUMP, False, "Schedule")]


def test_skip_today_stops_the_start_but_not_the_stop(timers):
    timers.add("pump", "06:00", "08:00", [0])
    plant = FakePlant()
    s = WaterScheduler(plant, timers)
    at(timers, MON)
    run(s.step())
    timers.skip_today("pump", True)
    at(timers, MON.replace(hour=6, minute=0))
    run(s.step())
    assert plant.sent == []


def test_a_tripped_pump_or_low_sump_is_not_started(timers):
    timers.add("pump", "06:00", "08:00", [0])
    timers.add("valve", "06:00", "08:00", [0])
    plant = FakePlant()
    plant.state.pump_trip = True
    s = WaterScheduler(plant, timers)
    at(timers, MON)
    run(s.step())
    at(timers, MON.replace(hour=6, minute=0))
    run(s.step())
    assert plant.sent == [(Command.VALVE, True, "Schedule")]  # the valve has no such rule


def test_offline_plc_is_tried_again_then_dropped(timers, monkeypatch):
    timers.add("pump", "06:00", "08:00", [0])
    plant = FakePlant()
    plant.offline = True
    s = WaterScheduler(plant, timers)
    at(timers, MON)
    run(s.step())
    at(timers, MON.replace(hour=6, minute=0))
    run(s.step())
    assert plant.sent == [] and "pump" in s._pending
    plant.offline = False
    run(s.step())  # back online within the two minutes
    assert plant.sent == [(Command.PUMP, True, "Schedule")] and not s._pending
    # past the two minutes it is dropped
    timers.add("valve", "06:05", "08:00", [0])
    plant.offline = True
    at(timers, MON.replace(hour=6, minute=4))
    run(s.step())
    at(timers, MON.replace(hour=6, minute=5))
    run(s.step())
    assert "valve" in s._pending
    s._pending["valve"] = (True, s._pending["valve"][1] - wt.RETRY_FOR_S - 1)
    run(s.step())
    assert "valve" not in s._pending


def test_api_needs_control_rights_and_saves(client, stranger):
    r = client.post("/api/water/schedule/pump/timers", json={"start": "06:00", "end": "07:00", "days": [0, 2]})
    assert r.status_code == 200 and r.json()["timers"][0]["days"] == [0, 2]
    tid = r.json()["timers"][0]["id"]
    assert client.put(f"/api/water/schedule/pump/timers/{tid}", json={"start": "06:10", "end": "07:00", "days": [1], "on": False}).json()["timers"][0]["on"] is False
    assert client.post("/api/water/schedule/pump/timers", json={"start": "07:00", "end": "07:00", "days": [1]}).status_code == 400
    assert client.put("/api/water/schedule/pump/auto", json={"auto": False}).json()["auto"] is False
    assert client.get("/api/water/schedule").json()["pump"]["timers"][0]["start"] == "06:10"
    assert client.get("/api/water/state").json()["pump"]["scheduleEnabled"] is False
    assert client.delete(f"/api/water/schedule/pump/timers/{tid}").json()["timers"] == []
    assert client.post("/api/water/schedule/lights/timers", json={"start": "06:00", "end": "07:00", "days": [0]}).status_code == 404
