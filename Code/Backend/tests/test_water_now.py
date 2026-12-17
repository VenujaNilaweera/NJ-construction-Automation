"""Water meter > Now: today's counter, minute by minute."""
from datetime import datetime

from app.db import queries
from app.domain import history

NOW = datetime(2026, 12, 11, 11, 30)


def test_the_counter_is_drawn_minute_by_minute_with_gaps(monkeypatch):
    saved = {"09:22": 525.0, "09:23": 530.0, "09:26": 540.0}
    monkeypatch.setattr(queries, "counter_by_minute", lambda *a: saved)
    monkeypatch.setattr(queries, "litres_by_day", lambda *a: {"2026-12-11": 15.0})
    got = history.trend("wmeter", "volume", "now", NOW)
    assert got["labels"] == ["09:22", "09:23", "09:24", "09:25", "09:26"]
    assert got["current"] == [525.0, 530.0, None, None, 540.0]
    assert [s["value"] for s in got["stats"]] == ["540.0", "15.0", "15.0", "525.0"]


def test_nothing_recorded_yet(monkeypatch):
    monkeypatch.setattr(queries, "counter_by_minute", lambda *a: {})
    got = history.trend("wmeter", "volume", "now", NOW)
    assert got["labels"] == [] and got["current"] == []
