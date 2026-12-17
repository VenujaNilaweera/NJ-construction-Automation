"""Schedule, history and the size limit, with the database replaced by plain data."""
from datetime import date, datetime, timedelta

import pytest

from app.api.routes.maintenance import next_date
from app.db import queries, size_limit
from app.domain import history

NOW = datetime(2026, 12, 8, 16, 30)


@pytest.mark.parametrize("repeat, expected", [("Every 2 weeks", date(2027, 1, 14)), ("Every 1 month", date(2027, 1, 31)),
                                              ("Every 3 months", date(2027, 3, 31)), ("", None)])
def test_next_date(repeat, expected):
    assert next_date(date(2026, 12, 31), repeat) == expected


def test_trend_keeps_missing_hours_empty(monkeypatch):
    monkeypatch.setattr(queries, "energy", lambda *a: {("ceb", "2026-12-08 09"): 4.0, ("ceb", "2026-12-08 10"): 6.0, ("ac", "2026-12-08 09"): 1.0})
    t = history.trend("ceb", "energy", "today", NOW)
    assert t["current"][9:11] == [4.0, 6.0] and t["current"][8] is None and len(t["labels"]) == 24
    assert t["stats"][0]["value"] == "10.0" and t["stats"][3]["value"] == "—"
    e = history.electricity("today", NOW)
    assert e["total"] == 10 and e["acKwh"] == 1 and e["building"][9] == 3


def test_the_running_hour_does_not_distort_average_or_comparison(monkeypatch):
    hours = {"2026-12-08 14": 4.0, "2026-12-08 15": 6.0, "2026-12-08 16": 1.0,   # 16:00 is still running
             "2026-12-07 14": 4.0, "2026-12-07 15": 4.0, "2026-12-07 16": 9.0}
    monkeypatch.setattr(queries, "energy", lambda *a: {("ceb", h): v for h, v in hours.items()})
    stats = history.trend("ceb", "energy", "today", NOW)["stats"]
    assert [s["value"] for s in stats] == ["11.0", "6.0", "5.0", "+25.0"]
    assert history.electricity("today", NOW)["runningNow"][13:18] == [0.0, 4.0, 10.0, 11.0, None]


def test_periods_without_data_show_dashes(monkeypatch):
    monkeypatch.setattr(queries, "energy", lambda *a: {})
    monkeypatch.setattr(queries, "water", lambda *a: {})
    monkeypatch.setattr(queries, "water_since_start", lambda: None)
    monkeypatch.setattr(queries, "last_counter", lambda before=None: None)
    assert [p["total"] for p in history.energy_periods(NOW)] == ["—"] * 3
    assert history.water_periods(NOW) == {"today": None, "yesterday": None, "month": None, "cumulative": None, "counter": None}


def test_water_periods_add_up_the_days(monkeypatch):
    days = {"2026-12-01": 300.0, "2026-12-07": 500.0, "2026-12-08": 120.0}   # litres of each day
    monkeypatch.setattr(queries, "water", lambda start, end, bucket: {d: v for d, v in days.items() if start.strftime("%Y-%m-%d") <= d < end.strftime("%Y-%m-%d")})
    monkeypatch.setattr(queries, "water_since_start", lambda: 900.0 + 1000.0)
    monkeypatch.setattr(queries, "last_counter", lambda before=None: 120.0)
    got = history.water_periods(NOW)
    assert got["today"] == 120.0 and got["yesterday"] == 500.0 and got["month"] == 920.0 and got["cumulative"] == 1900.0


def test_size_limit_deletes_only_when_over(monkeypatch):
    calls = []
    monkeypatch.setattr(size_limit, "size_bytes", lambda: 100)
    monkeypatch.setattr(size_limit, "delete_oldest_day", lambda: calls.append(1) or 0)
    size_limit.trim(200)
    assert not calls
    size_limit.trim(50)
    assert calls
