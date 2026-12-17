"""
Keeps the database under a size limit by deleting the OLDEST history. Optional.

It runs only on a PC where NJ_DB_MAX_GB is set (in Backend/.env), for example:
    NJ_DB_MAX_GB=2
Without it nothing is ever deleted.

Rules:
  * only readings and the log are trimmed; the maintenance schedule is never touched
  * once an hour, at most one day of the oldest data is removed
  * the last 7 days are always kept
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta

from app.db.database import cursor

log = logging.getLogger("nj.size")

KEEP_DAYS = 7
CHECK_EVERY_S = 3600
HISTORY = (("meter_readings", "taken_at"), ("site_readings", "taken_at"), ("events", "happened_at"))


def size_bytes() -> int:
    with cursor() as cur:
        cur.execute("SET SESSION information_schema_stats_expiry = 0")  # current figures, not yesterday's
        cur.execute("SELECT COALESCE(SUM(data_length + index_length), 0) AS n "
                    "FROM information_schema.tables WHERE table_schema = DATABASE()")
        return int(cur.fetchone()["n"])


def delete_oldest_day() -> int:
    """Remove the oldest day of history. Returns the number of rows removed."""
    with cursor() as cur:
        oldest = []
        for table, column in HISTORY:
            cur.execute(f"SELECT MIN({column}) AS t FROM {table}")
            oldest.append(cur.fetchone()["t"])
        oldest = [t for t in oldest if t]
        if not oldest:
            return 0
        next_day = datetime.combine(min(oldest).date(), datetime.min.time()) + timedelta(days=1)
        cutoff = min(next_day, datetime.now() - timedelta(days=KEEP_DAYS))
        removed = 0
        for table, column in HISTORY:
            removed += cur.execute(f"DELETE FROM {table} WHERE {column} < %s", (cutoff,))
        return removed


def trim(limit_bytes: int) -> int:
    size = size_bytes()
    if size <= limit_bytes:
        return 0
    removed = delete_oldest_day()
    if removed:
        with cursor() as cur:
            cur.execute("ANALYZE TABLE meter_readings, site_readings, events")  # refresh the size figures
            cur.fetchall()
        log.info("Database was %.2f GB: removed %d old rows", size / 1024**3, removed)
    return removed


async def keep_below(limit_gb: float) -> None:
    while True:
        try:
            await asyncio.to_thread(trim, int(limit_gb * 1024**3))
        except Exception:
            log.warning("Could not check the database size", exc_info=True)
        await asyncio.sleep(CHECK_EVERY_S)
