"""History of the water meter: hours today, whole days for a week or month."""
from datetime import datetime

from app.db import queries
from app.domain import history

NOW = datetime(2026, 12, 10, 10, 4)


def test_week_shows_each_days_litres_and_today_total_is_the_meter_count(monkeypatch):
    days = {"2026-12-08": 329.0, "2026-12-10": 372.0}
    hours = {"2026-12-10 08": 18.0, "2026-12-10 09": 25.0}

    def water(start, end, bucket):
        return {k: v for k, v in (days if bucket == "day" else hours).items() if start.strftime("%Y-%m-%d") <= k[:10] < end.strftime("%Y-%m-%d")}
    monkeypatch.setattr(queries, "water", water)

    week = history.trend("wmeter", "volume", "week", NOW)
    assert week["granularity"] == "Each day" and week["current"][-1] == 372.0 and 329.0 in week["current"]
    assert [s["value"] for s in week["stats"]][0] == "701.0"   # TOTAL of the days

    today = history.trend("wmeter", "volume", "today", NOW)
    assert today["stats"][0]["value"] == "372.0" and today["stats"][0]["sub"] == "counted by the meter today"  # not just the recorded 43
    assert today["current"][8] == 18.0 and today["current"][9] == 25.0
