"""
Who stopped the server, and when. Kept in the events table (Excel: sheet "Equipment").

Shutting down needs an admin PIN (tray icon, "Shut down server"). Ending it by force, or switching the PC off,
cannot be asked for a PIN: the next start records that it stopped without one.
"""
from __future__ import annotations

import logging
from datetime import datetime
from pathlib import Path

from app.db import audit, records

log = logging.getLogger("nj.server")


def still_alive(folder: Path) -> None:
    """Called every few seconds: after a forced stop this file tells until when the server ran."""
    try:
        (folder / "alive.txt").write_text(datetime.now().isoformat(timespec="seconds"))
    except OSError:
        pass


def _alive_until(folder: Path) -> datetime | None:
    try:
        return datetime.fromisoformat((folder / "alive.txt").read_text())
    except (OSError, ValueError):
        return None


def _save(name: str, state: str, who: str | None = None) -> None:
    records.save_event(datetime.now().replace(microsecond=0), "equipment", name, state, who)


def started(folder: Path) -> None:
    try:
        if records.last_server_state() == "Started":
            _save("Server stopped without PIN (forced or PC off)", "Stopped")
            last = audit.last_login()
            audit.add("server", "Server FORCE stopped, no PIN (Task Manager or PC off)" + (f". Last login: {last}" if last else ""),
                      "Unknown", at=_alive_until(folder))
        _save("Server started", "Started")
        audit.add("server", "Server started", "System")
    except Exception:
        log.warning("Could not record the server start", exc_info=True)


def stopped(who: str, device: str) -> None:
    log.info("Server shut down by %s on %s", who, device)  # in backend.log also when the database is down
    try:
        audit.add("server", "Server stopped, app closed" if who == "App closed" else "Server shut down with PIN", who, device=device)
        _save(f"Server shut down by {who}", "Stopped", f"{who} · {device}")
    except Exception:
        log.warning("Could not record the shut down", exc_info=True)
