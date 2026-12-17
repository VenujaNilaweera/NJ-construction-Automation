"""Reads and writes of the tables. All the SQL for recording is here."""
import time
from datetime import timedelta

from app.db import queries
from app.db.database import cursor


def save_readings(at, meters, site):
    """meters: (meter, volts, amps, hz, pf, kw) each. site: water, tank, sump, pump, valve, indoor, outdoor."""
    with cursor() as cur:
        for meter, *values in meters:
            cur.execute(
                "INSERT INTO meter_readings (meter, taken_at, volts, amps, hz, pf, kw) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s)", (meter, at, *values))
        cur.execute(
            "INSERT INTO site_readings (taken_at, water_total_l, tank_m, sump_pct, pump_on, valve_on, indoor_on, outdoor_on) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)", (at, *site))
    if site[0] is not None and queries.daily_table_ready():
        save_day_litres(at)


def save_day_litres(at):
    """Work out the litres of that day again from its readings and keep it (water_daily is never trimmed)."""
    start = at.replace(hour=0, minute=0, second=0, microsecond=0)
    litres = queries.litres_by_day(start, start + timedelta(days=1)).get(f"{start:%Y-%m-%d}")
    if litres is None:
        return
    with cursor() as cur:
        cur.execute("INSERT INTO water_daily (day, litres, updated_at) VALUES (%s, %s, %s) "
                    "ON DUPLICATE KEY UPDATE litres = VALUES(litres), updated_at = VALUES(updated_at)",
                    (start.date(), int(litres), at))


_who_column = {"there": False, "checked": float("-inf")}


def can_save_who():
    """Has Database/04_add_who.sql been run? Looks again every minute until it has."""
    if not _who_column["there"] and time.monotonic() - _who_column["checked"] > 60:
        with cursor() as cur:
            cur.execute("SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() "
                        "AND table_name = 'events' AND column_name = 'done_by'")
            _who_column.update(there=cur.fetchone()["n"] == 1, checked=time.monotonic())
    return _who_column["there"]


def save_event(at, kind, name, state, done_by=None):
    with_who = done_by is not None and can_save_who()
    with cursor() as cur:
        if with_who:
            cur.execute("INSERT INTO events (happened_at, kind, name, state, done_by) VALUES (%s, %s, %s, %s, %s)",
                        (at, kind, name, state, done_by))
        else:
            cur.execute("INSERT INTO events (happened_at, kind, name, state) VALUES (%s, %s, %s, %s)",
                        (at, kind, name, state))


def last_server_state():
    """"Started" or "Stopped": what the log last said about the server. None = never."""
    with cursor() as cur:
        cur.execute("SELECT state FROM events WHERE name LIKE 'Server %%' ORDER BY id DESC LIMIT 1", ())
        row = cur.fetchone()
    return row["state"] if row else None


def command_saved(at, name):
    with cursor() as cur:
        cur.execute("SELECT 1 FROM events WHERE kind = 'command' AND name = %s AND happened_at = %s LIMIT 1", (name, at))
        return cur.fetchone() is not None


def last_state(name):
    """What the log last said about this name, or None."""
    with cursor() as cur:
        cur.execute("SELECT state FROM events WHERE name = %s AND kind <> 'command' ORDER BY id DESC LIMIT 1", (name,))
        row = cur.fetchone()
    return row["state"] if row else None
