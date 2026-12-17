"""
The activity log (table `audit`, made by Database/04_activity_log.sql): who did what, and who allowed it.

    command    a button pressed on a PC or phone
    user       a user added, changed or removed, or a PIN changed
    login      logged in, or a wrong PIN
    settings   connection, alarm levels, phone file
    server     started, shut down (by whom), or stopped by force
    phone      the phone app was shut down

Writing never stops the app: without the table or the database the line still goes to backend.log.
The size limit never deletes from this table.
"""
from __future__ import annotations

import logging
import socket
import time
from datetime import datetime

from app.db.database import cursor

log = logging.getLogger("nj.audit")

enabled = False  # set by main.py; tests leave it off, so they never touch the real database
_table = {"there": False, "checked": float("-inf")}


def ready() -> bool:
    """Has the SQL script been run? Looks again every 30 seconds until it has."""
    if not enabled:
        return False
    if not _table["there"] and time.monotonic() - _table["checked"] > 30:
        try:
            with cursor() as cur:
                cur.execute("SELECT COUNT(*) AS n FROM information_schema.tables "
                            "WHERE table_schema = DATABASE() AND table_name = 'audit'")
                _table["there"] = cur.fetchone()["n"] == 1
        except Exception:
            log.warning("Cannot look for the activity table", exc_info=True)
        _table["checked"] = time.monotonic()
    return _table["there"]


def add(kind: str, action: str, who: str, authorized_by: str = "", device: str = "", at: datetime | None = None) -> None:
    device = device or socket.gethostname()
    if enabled:
        log.info("%s: %s | by %s%s | %s", kind, action, who, f" (allowed by {authorized_by})" if authorized_by else "", device)
    if not ready():
        return
    try:
        with cursor() as cur:
            cur.execute("INSERT INTO audit (happened_at, kind, action, who, authorized_by, device) VALUES (%s, %s, %s, %s, %s, %s)",
                        (at or datetime.now().replace(microsecond=0), kind, action[:200], who[:40], authorized_by[:40], device[:60]))
    except Exception:
        log.warning("Could not save to the activity log", exc_info=True)


def last_login() -> str:
    """Who logged in last on this PC, from the log."""
    if not ready():
        return ""
    with cursor() as cur:
        cur.execute("SELECT who FROM audit WHERE kind = 'login' AND action = 'Logged in' ORDER BY id DESC LIMIT 1", ())
        row = cur.fetchone()
        return row["who"] if row else ""


def command_saved(at: datetime, action: str, kind: str = "command") -> bool:
    with cursor() as cur:
        cur.execute("SELECT 1 FROM audit WHERE kind = %s AND happened_at = %s AND action = %s LIMIT 1", (kind, at, action))
        return cur.fetchone() is not None


def latest(limit: int = 300) -> list[dict]:
    if not ready():
        return []
    with cursor() as cur:
        cur.execute("SELECT * FROM audit ORDER BY happened_at DESC, id DESC LIMIT %s", (limit,))
        return list(cur.fetchall())


def between(kind: str | None, start: datetime, end: datetime) -> list[dict]:
    if not ready():
        return []
    with cursor() as cur:
        cur.execute("SELECT * FROM audit WHERE happened_at >= %s AND happened_at < %s AND (%s IS NULL OR kind = %s) "
                    "ORDER BY happened_at, id", (start, end, kind, kind))
        return list(cur.fetchall())
