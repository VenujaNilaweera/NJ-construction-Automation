"""What the screens read from the database, and the maintenance schedule. (Recording is in records.py.)"""
from __future__ import annotations

import time
from datetime import date, datetime, timedelta

from app.db.database import cursor

# Each row is the average of one minute. It counts for the time since the previous row; after a longer
# gap (the app was closed) it counts for its own minute only: nothing is guessed.
MINUTE_S, MAX_GAP_S = 60, 90

BUCKET = {"minute": "DATE_FORMAT(taken_at, '%%Y-%%m-%%d %%H:%%i')", "hour": "DATE_FORMAT(taken_at, '%%Y-%%m-%%d %%H')", "day": "DATE_FORMAT(taken_at, '%%Y-%%m-%%d')"}


def energy(start: datetime, end: datetime, bucket: str) -> dict[tuple[str, str], float]:
    """kWh per (meter, hour or day). Solar counts what it produced."""
    with cursor() as cur:
        cur.execute(f"""
            SELECT meter, {BUCKET[bucket]} AS b, SUM(ABS(kw) * IF(since <= %s, since, %s)) / 3600 AS kwh FROM (
                SELECT meter, taken_at, kw, TIMESTAMPDIFF(SECOND,
                       LAG(taken_at) OVER (PARTITION BY meter ORDER BY taken_at), taken_at) AS since
                FROM meter_readings WHERE taken_at >= %s AND taken_at < %s) r
            GROUP BY meter, b""", (MAX_GAP_S, MINUTE_S, start, end))
        return {(row["meter"], row["b"]): float(row["kwh"]) for row in cur.fetchall()}


def averages(meter: str, column: str, start: datetime, end: datetime, bucket: str) -> dict[str, float]:
    value = {"kw": "ABS(kw)", "volts": "volts", "amps": "amps"}[column]
    with cursor() as cur:
        cur.execute(f"SELECT {BUCKET[bucket]} AS b, AVG({value}) AS v FROM meter_readings "
                    "WHERE meter = %s AND taken_at >= %s AND taken_at < %s GROUP BY b", (meter, start, end))
        return {row["b"]: float(row["v"]) for row in cur.fetchall()}


_daily_table = {"there": False, "checked": float("-inf")}


def daily_table_ready() -> bool:
    """Has Database/05_water_daily.sql been run? Looks again every 30 seconds until it has."""
    if not _daily_table["there"] and time.monotonic() - _daily_table["checked"] > 30:
        with cursor() as cur:
            cur.execute("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'water_daily'")
            _daily_table.update(there=cur.fetchone()["n"] == 1, checked=time.monotonic())
    return _daily_table["there"]


def counted(previous: float | None, readings) -> float:
    """Litres the meter counted over these readings of the PLC's counter, one after the other.
    A rise is water. A lower number means the counter was reset: it has counted its new value since then.
    previous = the reading just before; None = nothing was ever recorded, so the first reading counts as it is."""
    total = 0.0
    for value in readings:
        total += value - previous if previous is not None and value >= previous else value
        previous = value
    return total


def last_counter(before: datetime | None = None) -> float | None:
    """The PLC's water counter as last recorded (before that time)."""
    with cursor() as cur:
        cur.execute("SELECT water_total_l FROM site_readings WHERE water_total_l IS NOT NULL AND taken_at < %s "
                    "ORDER BY taken_at DESC LIMIT 1", (before or datetime(9999, 1, 1),))
        row = cur.fetchone()
    return None if row is None else float(row["water_total_l"])


def counter_by_minute(start: datetime, end: datetime) -> dict[str, float]:
    """The PLC's water counter as saved each minute, {"HH:MM": value}."""
    with cursor() as cur:
        cur.execute("SELECT DATE_FORMAT(taken_at, '%%H:%%i') AS b, water_total_l AS v FROM site_readings "
                    "WHERE water_total_l IS NOT NULL AND taken_at >= %s AND taken_at < %s ORDER BY taken_at", (start, end))
        return {row["b"]: float(row["v"]) for row in cur.fetchall()}


def litres_by_day(start: datetime, end: datetime) -> dict[str, float]:
    """Litres of each day in the period, worked out from the recorded counter readings."""
    with cursor() as cur:
        cur.execute("SELECT DATE_FORMAT(taken_at, '%%Y-%%m-%%d') AS b, water_total_l AS v FROM site_readings "
                    "WHERE water_total_l IS NOT NULL AND taken_at >= %s AND taken_at < %s ORDER BY taken_at", (start, end))
        rows = cur.fetchall()
    days: dict[str, list[float]] = {}
    for row in rows:
        days.setdefault(row["b"], []).append(float(row["v"]))
    previous, out = last_counter(start) if days else None, {}
    for day, readings in days.items():
        out[day] = counted(previous, readings)
        previous = readings[-1]
    return out


def water(start: datetime, end: datetime, bucket: str) -> dict[str, float]:
    """Litres per hour or per day.
    Per day: from water_daily (one row a day, never trimmed); without that table, from the readings.
    Per hour: from the readings. Time the app was closed for belongs to no known hour."""
    if bucket == "day":
        if not daily_table_ready():
            return litres_by_day(start, end)
        with cursor() as cur:
            cur.execute("SELECT DATE_FORMAT(day, '%%Y-%%m-%%d') AS b, litres FROM water_daily WHERE day >= %s AND day <= %s",
                        (start.date(), (end - timedelta(seconds=1)).date()))
            return {row["b"]: float(row["litres"]) for row in cur.fetchall()}
    return {row["b"]: float(row["litres"]) for row in _water_rises(start, end, BUCKET[bucket], """
            WHERE taken_at >= %s AND (before_at IS NULL OR DATE(before_at) = DATE(taken_at)
                                      OR TIMESTAMPDIFF(SECOND, before_at, taken_at) <= %s)""", (start, MAX_GAP_S))}


def water_used(start: datetime, end: datetime) -> float | None:
    """All litres the meter counted in the period (the days added up), also while the app was closed."""
    days = water(start, end, "day")
    return sum(days.values()) if days else None


def reset_water_history() -> int:
    """Developer tool: forget the saved daily totals before today. Today's stay.
    Returns how many days were deleted. Needs water_daily (Database/05_water_daily.sql)."""
    if not daily_table_ready():
        raise LookupError("The table water_daily does not exist yet. Run Database/05_water_daily.sql first.")
    with cursor() as cur:
        return cur.execute("DELETE FROM water_daily WHERE day < CURDATE()")


def water_since_start() -> float | None:
    """Every litre since the first day that was recorded: the days added up."""
    if not daily_table_ready():
        days = litres_by_day(datetime(2000, 1, 1), datetime(9999, 1, 1))
        return sum(days.values()) if days else None
    with cursor() as cur:
        cur.execute("SELECT SUM(litres) AS litres FROM water_daily")
        row = cur.fetchone()
    return None if row is None or row["litres"] is None else float(row["litres"])


def _water_rises(start: datetime, end: datetime, group: str, where: str, values: tuple) -> list[dict]:
    with cursor() as cur:  # begins a little before `start`, so the first minute has something to compare with
        cur.execute(f"""
            SELECT {group} AS b, SUM(IF(rise < 0, water_total_l, COALESCE(rise, 0))) AS litres FROM (
                SELECT taken_at, water_total_l, water_total_l - LAG(water_total_l) OVER (ORDER BY taken_at) AS rise,
                       LAG(taken_at) OVER (ORDER BY taken_at) AS before_at
                FROM site_readings WHERE water_total_l IS NOT NULL AND taken_at >= %s AND taken_at < %s) r
            {where} GROUP BY b""", (start - timedelta(seconds=MAX_GAP_S), end, *values))
        return list(cur.fetchall())


def alarm_log(limit: int = 50) -> list[dict]:
    with cursor() as cur:
        cur.execute("SELECT id, happened_at, name, state FROM events WHERE kind = 'alarm' ORDER BY id DESC LIMIT %s", (limit,))
        return list(cur.fetchall())


# ---- for the Excel report --------------------------------------------------------------------------
def minutes(meters: list[str], start: datetime, end: datetime) -> list[dict]:
    marks = ", ".join(["%s"] * len(meters))
    with cursor() as cur:
        cur.execute(f"SELECT * FROM meter_readings WHERE meter IN ({marks}) AND taken_at >= %s AND taken_at < %s "
                    "ORDER BY taken_at, meter", (*meters, start, end))
        return list(cur.fetchall())


def site(start: datetime, end: datetime) -> list[dict]:
    with cursor() as cur:
        cur.execute("SELECT * FROM site_readings WHERE taken_at >= %s AND taken_at < %s ORDER BY taken_at", (start, end))
        return list(cur.fetchall())


def events_between(kind: str, start: datetime, end: datetime) -> list[dict]:
    with cursor() as cur:
        cur.execute("SELECT * FROM events WHERE kind = %s AND happened_at >= %s "
                    "AND happened_at < %s ORDER BY id", (kind, start, end))
        return list(cur.fetchall())


# ---- maintenance schedule ----------------------------------------------------------------------
def maintenance() -> list[dict]:
    """Everything still to do, and what was done in the last 120 days."""
    with cursor() as cur:
        cur.execute("SELECT * FROM maintenance WHERE done_at IS NULL OR due_date >= %s ORDER BY due_date, start_time",
                    (date.today() - timedelta(days=120),))
        return list(cur.fetchall())


def job(job_id: int) -> dict | None:
    with cursor() as cur:
        cur.execute("SELECT * FROM maintenance WHERE id = %s", (job_id,))
        return cur.fetchone()


def add_job(fields: dict) -> int:
    names = list(fields)
    with cursor() as cur:
        cur.execute(f"INSERT INTO maintenance ({', '.join(names)}) VALUES ({', '.join(['%s'] * len(names))})",
                    [fields[n] for n in names])
        return int(cur.lastrowid)


def change_job(job_id: int, fields: dict) -> None:
    with cursor() as cur:
        cur.execute(f"UPDATE maintenance SET {', '.join(f'{n} = %s' for n in fields)} WHERE id = %s",
                    [*fields.values(), job_id])


def delete_job(job_id: int) -> bool:
    with cursor() as cur:
        return cur.execute("DELETE FROM maintenance WHERE id = %s", (job_id,)) == 1
