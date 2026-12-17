"""
Turns stored readings into the shapes of the History and Energy screens (UI/src/lib/types.ts).
No data for an hour or day stays None: it is never shown as zero.
"""
from __future__ import annotations

from datetime import datetime, timedelta

from app.db import queries

# history source id -> meter in the database
METER_OF = {"ceb": "ceb", "total": "ceb", "solar": "solar", "gen": "gen", "acs": "ac", "car": "car"}
COLUMN_OF = {"power": "kw", "voltage": "volts", "current": "amps"}
NAMES = {"today": ("Today", "Yesterday"), "week": ("Last 7 days", "7 days before"), "month": ("Last 30 days", "30 days before")}
DAYS = {"week": 7, "month": 30}


def midnight(moment: datetime) -> datetime:
    return moment.replace(hour=0, minute=0, second=0, microsecond=0)


def short_day(day: datetime) -> str:
    return f"{day.day} {day:%b}"


def periods_of(range_: str, now: datetime):
    """(labels, previous labels, current keys, previous keys, bucket, start of previous, end)."""
    today = midnight(now)
    if range_ == "today":
        hours = [f"{h:02d}:00" for h in range(24)]
        keys = lambda day: [f"{day:%Y-%m-%d} {h:02d}" for h in range(24)]  # noqa: E731
        return hours, hours, keys(today), keys(today - timedelta(1)), "hour", today - timedelta(1), today + timedelta(1)
    n = DAYS[range_]
    current = [today - timedelta(n - 1 - i) for i in range(n)]
    previous = [d - timedelta(n) for d in current]
    label = (lambda d: f"{d:%a} {d.day}") if range_ == "week" else short_day
    return ([label(d) for d in current], [label(d) for d in previous], [f"{d:%Y-%m-%d}" for d in current],
            [f"{d:%Y-%m-%d}" for d in previous], "day", previous[0], today + timedelta(1))


def period_text(range_: str, now: datetime, back: int = 0) -> str:
    if range_ == "today":
        day = now - timedelta(back)
        return f"{day:%a} {short_day(day)} {day.year}"
    n = DAYS[range_]
    return f"{short_day(now - timedelta(n - 1 + back * n))} – {short_day(now - timedelta(back * n))}"


def number(value: float, decimals: int = 1) -> str:
    return f"{value:,.{decimals}f}"


def stat(label: str, value: float | str | None, unit: str = "", sub: str = "") -> dict:
    text = value if isinstance(value, str) else "—" if value is None else number(value)
    return {"label": label, "value": text, "unit": unit if value is not None else "", "sub": sub}


def change(now_sum: float, before_sum: float) -> str | None:
    return None if before_sum <= 0 else f"{'+' if now_sum >= before_sum else '−'}{abs(now_sum - before_sum) / before_sum * 100:.1f}"


def stats_for(kind: str, range_: str, labels, current, previous, unit: str, now: datetime) -> list[dict]:
    values = [v for v in current if v is not None]
    at = lambda v: labels[current.index(v)] if v is not None else ""  # noqa: E731
    low, high = (min(values), max(values)) if values else (None, None)
    average = sum(values) / len(values) if values else None
    if kind == "line":
        return [stat("NOW", values[-1] if values else None, unit, "latest recorded"),
                stat("LOWEST", low, unit, at(low)), stat("HIGHEST", high, unit, at(high)),
                stat("AVERAGE", average, unit, "of the recorded values")]
    per = "HOUR" if range_ == "today" else "DAY"
    # Compare like with like: only finished hours (or days) count, never the one still running.
    upto = now.hour if range_ == "today" else len(current) - 1
    finished = [v for v in current[:upto] if v is not None]
    average = sum(finished) / len(finished) if finished else None
    pairs = [(c, p) for c, p in zip(current[:upto], previous[:upto]) if c is not None and p is not None]
    against = change(sum(c for c, _ in pairs), sum(p for _, p in pairs))
    return [stat("SO FAR TODAY" if range_ == "today" else "TOTAL", sum(values) if values else None, unit, "recorded"),
            stat(f"BUSIEST {per}", high, unit, at(high)),
            stat(f"TYPICAL PER {per}", average, unit, f"average of {len(finished)} finished" if finished else f"after the first full {per.lower()}"),
            stat("COMPARED WITH " + ("YESTERDAY" if range_ == "today" else f"LAST {range_.upper()}"),
                 against, "%", "needs the earlier period" if against is None else "same times")]


def supply(data: dict, key: str) -> float | None:
    """What the building took in one hour or day: CEB + generator."""
    values = [data[(m, key)] for m in ("ceb", "gen") if (m, key) in data]
    return sum(values) if values else None


def readings(source: str, metric: str, range_: str, now: datetime) -> dict:
    """Power, voltage or current as a line: 1-minute averages today, hourly averages for a week or month.
    The line starts at the first recorded value; a time with nothing recorded is a gap (None)."""
    today = midnight(now)
    start = today - timedelta(DAYS.get(range_, 1) - 1)
    bucket, step, key = (("minute", timedelta(minutes=1), "%Y-%m-%d %H:%M") if range_ == "today"
                         else ("hour", timedelta(hours=1), "%Y-%m-%d %H"))
    meter = METER_OF[source]
    data = queries.averages(meter, COLUMN_OF[metric], start, today + timedelta(1), bucket) if meter else {}
    times = []
    if data:
        at, last = datetime.strptime(min(data), key), datetime.strptime(max(data), key)
        while at <= last:
            times.append(at)
            at += step
    labels = [f"{t:%H:%M}" if range_ == "today" else f"{short_day(t)} {t:%H:%M}" for t in times]
    current = [None if (v := data.get(t.strftime(key))) is None else round(v, 2) for t in times]
    unit = {"power": "kW", "voltage": "V", "current": "A"}[metric]
    return {
        "labels": labels, "previousLabels": [], "current": current, "partialLast": False, "unit": unit,
        "granularity": "1-minute averages" if range_ == "today" else "Hourly averages",
        "periodText": period_text(range_, now), "previousText": period_text(range_, now, 1),
        "currentName": NAMES[range_][0], "previousName": NAMES[range_][1],
        "stats": stats_for("line", range_, labels, current, [], unit, now),
    }


def water_now(now: datetime) -> dict:
    """Today's water counter minute by minute, as it climbs. A minute with nothing recorded is a gap."""
    today = midnight(now)
    saved = queries.counter_by_minute(today, today + timedelta(1))
    labels: list[str] = []
    if saved:
        at, last = (today + timedelta(hours=int(k[:2]), minutes=int(k[3:])) for k in (min(saved), max(saved)))
        while at <= last:
            labels.append(f"{at:%H:%M}")
            at += timedelta(minutes=1)
    current = [saved.get(k) for k in labels]
    values = [v for v in current if v is not None]
    recent = [saved[k] for k in labels[-11:] if k in saved]
    used = queries.litres_by_day(today, today + timedelta(1)).get(f"{now:%Y-%m-%d}") if values else None
    return {
        "labels": labels, "previousLabels": [], "current": current, "previous": [], "partialLast": False, "unit": "L",
        "granularity": "The counter, minute by minute", "periodText": period_text("today", now), "previousText": "",
        "currentName": "Counter", "previousName": "",
        "stats": [stat("ON THE COUNTER", values[-1] if values else None, "L", "latest from the PLC"),
                  stat("LITRES COUNTED TODAY", used, "L", "resets included"),
                  stat("LAST 10 MINUTES", queries.counted(recent[0], recent[1:]) if recent else None, "L", "flowing now" if len(set(recent)) > 1 else "no flow"),
                  stat("FIRST READING", values[0] if values else None, "L", labels[0] if labels else "")],
    }


def trend(source: str, metric: str, range_: str, now: datetime | None = None) -> dict:
    now = now or datetime.now()
    if metric == "volume" and range_ == "now":
        return water_now(now)
    if metric in COLUMN_OF:
        return readings(source, metric, range_, now)
    labels, previous_labels, keys, previous_keys, bucket, start, end = periods_of(range_, now)
    kind, unit = "bars", "kWh"
    if metric == "volume":
        data, unit = queries.water(start, end, bucket), "L"
    else:
        meter = METER_OF[source]
        energy = queries.energy(start, end, bucket)
        if source == "total":
            data = {k: supply(energy, k) for k in keys + previous_keys}
        else:
            data = {b: v for (m, b), v in energy.items() if m == meter}
    current = [None if (v := data.get(k)) is None else round(v, 2) for k in keys]
    previous = [None if (v := data.get(k)) is None else round(v, 2) for k in previous_keys]
    stats = stats_for(kind, range_, labels, current, previous, unit, now)
    if metric == "volume" and range_ == "today":
        # The hours only hold what was recorded hour by hour. The day's total also has what was counted while the app was closed.
        day = queries.water(midnight(now), midnight(now) + timedelta(1), "day").get(now.strftime("%Y-%m-%d"))
        stats[0] = stat("SO FAR TODAY", day, unit, "counted by the meter today")
    return {
        "labels": labels, "previousLabels": previous_labels, "current": current,
        "previous": previous,
        "partialLast": True, "unit": unit,
        "granularity": "Each hour" if range_ == "today" else "Each day",
        "periodText": period_text(range_, now), "previousText": period_text(range_, now, 1),
        "currentName": NAMES[range_][0], "previousName": NAMES[range_][1],
        "stats": stats,
    }


def electricity(range_: str, now: datetime | None = None) -> dict:
    """The building's use (CEB + generator), split into AC and the rest."""
    now = now or datetime.now()
    labels, _, keys, previous_keys, bucket, start, end = periods_of(range_, now)
    data = queries.energy(start, end, bucket)
    series = lambda meter, wanted: [None if (v := data.get((meter, k))) is None else round(v, 2) for k in wanted]  # noqa: E731
    used = lambda wanted: [None if (v := supply(data, k)) is None else round(v, 2) for k in wanted]  # noqa: E731
    all_, ac, before = used(keys), series("ac", keys), used(previous_keys)
    building = [None if c is None else round(max(c - (a or 0), 0), 2) for c, a in zip(all_, ac)]

    def running(values):
        """Adds up to the last recorded value; starts from 0 just before the first one."""
        recorded = [i for i, v in enumerate(values) if v is not None]
        out: list[float | None] = [None] * len(values)
        if recorded:
            total = 0.0
            for i in range(recorded[0], recorded[-1] + 1):
                total += values[i] or 0
                out[i] = round(total, 2)
            if recorded[0] > 0:
                out[recorded[0] - 1] = 0.0
        return out

    total = sum(v or 0 for v in all_)
    ac_total = sum(v or 0 for v in ac)
    stats = stats_for("bars", range_, labels, all_, before, "kWh", now)
    biggest = "—" if not total else "AC" if ac_total > total - ac_total else "Building"
    stats[0]["label"] = "USED SO FAR TODAY" if range_ == "today" else "USED IN TOTAL"
    return {
        "labels": labels, "building": building, "ac": ac,
        "runningNow": running(all_), "runningBefore": running(before),
        "partialLast": True, "unit": "kWh", "granularity": "Each hour" if range_ == "today" else "Each day",
        "periodText": period_text(range_, now), "currentName": NAMES[range_][0], "previousName": NAMES[range_][1],
        "total": round(total, 2), "buildingKwh": round(max(total - ac_total, 0), 2), "acKwh": round(ac_total, 2),
        "stats": [stats[0], stats[1], stats[3], stat("BIGGEST USER", biggest, "", "AC against everything else")],
    }


# ---- today / yesterday / this month ---------------------------------------------------------------
def spans(now: datetime) -> list[tuple[str, str, datetime, datetime]]:
    today = midnight(now)
    return [("Today", "From beginning of day", today, today + timedelta(1)),
            ("Yesterday", "Full day", today - timedelta(1), today),
            ("This month", "Month to date", today.replace(day=1), today + timedelta(1))]


def energy_periods(now: datetime | None = None) -> list[dict]:
    """The three consumption cards. % is each source's share of total supply (CEB + generator)."""
    out = []
    for title, note, start, end in spans(now or datetime.now()):
        totals: dict[str, float] = {}
        for (meter, _), kwh in queries.energy(start, end, "day").items():
            totals[meter] = totals.get(meter, 0) + kwh
        total = totals.get("ceb", 0) + totals.get("gen", 0)
        rows = []
        for name, kind, meter in (("CEB", "ceb", "ceb"), ("Generator", "generator", "gen"), ("AC", "ac", "ac"),
                                  ("Solar", "solar", "solar"), ("Car Charger", "car", "car")):
            kwh = totals.get(meter)
            rows.append({"name": name, "kind": kind, "kwh": "—" if kwh is None else number(kwh),
                         "pct": "—" if kwh is None else number(kwh / total * 100) if total else "0.0"})
        out.append({"title": title, "note": note, "total": number(total) if totals else "—", "rows": rows})
    return out


def water_periods(now: datetime | None = None) -> dict[str, float | None]:
    """Litres counted today, yesterday, this month and since the first recorded day, and the counter as last recorded."""
    result: dict[str, float | None] = {}
    for key, (_, _, start, end) in zip(("today", "yesterday", "month"), spans(now or datetime.now())):
        data = queries.water(start, end, "day")
        result[key] = sum(data.values()) if data else None
    result["cumulative"] = queries.water_since_start()
    result["counter"] = queries.last_counter()
    return result
