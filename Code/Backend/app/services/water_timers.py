"""
Timers for the water pump and the garden valve: "on from 06:00 to 08:00 on Mon to Fri".

The server PC keeps the timers (water_timers.json in the data folder) and sends the commands itself,
as the user "Schedule". It only acts at a start or stop time it sees; it does not keep forcing the
state, so a manual switch holds until the next start or stop time. Changing a timer, or the Auto
switch, never switches anything at once: it takes effect from the next start or stop time.

Rules that protect the plant (WaterScheduler.step):
  * a start is skipped when the pump has tripped, the sump is low, or "Skip today" is set (a stop is still sent)
  * when the PLC is offline at the moment, the command is tried again for two minutes, then dropped and logged
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import secrets
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Callable

from app.db import audit
from app.services.accounts import Operator
from app.sources.base import Command, CommandNotSupported, SourceError

log = logging.getLogger("nj.timers")

DEVICES = ("pump", "valve")
COMMAND_OF = {"pump": Command.PUMP, "valve": Command.VALVE}
WORD = {"pump": ("on", "off"), "valve": ("open", "close")}
MAX_TIMERS = 8
TIME_RULE = re.compile(r"([01]\d|2[0-3]):[0-5]\d")
DAY_NAMES = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
RETRY_FOR_S = 120
TICK_S = 10


class BadTimer(ValueError):
    """The timer the user typed cannot be saved. The message says why."""


def minutes(text: str) -> int:
    return int(text[:2]) * 60 + int(text[3:])


def check_timer(start: str, end: str, days: list[int]) -> tuple[str, str, list[int]]:
    if not TIME_RULE.fullmatch(start or "") or not TIME_RULE.fullmatch(end or ""):
        raise BadTimer("Times must look like 06:30")
    if start == end:
        raise BadTimer("Start and stop must be different times")
    days = sorted(set(days))
    if not days or any(d not in range(7) for d in days):
        raise BadTimer("Choose at least one day")
    return start, end, days


def in_window(timers: list[dict], at: datetime) -> bool:
    """Is any enabled timer running at this moment? A timer that stops before it starts runs past midnight."""
    now, today = at.hour * 60 + at.minute, at.weekday()
    for t in timers:
        if not t["on"]:
            continue
        start, end = minutes(t["start"]), minutes(t["end"])
        if start < end:
            if today in t["days"] and start <= now < end:
                return True
        elif (today in t["days"] and now >= start) or ((today - 1) % 7 in t["days"] and now < end):
            return True
    return False


class WaterTimers:
    def __init__(self, data_dir: Path, clock: Callable[[], datetime] = datetime.now) -> None:
        self._file = data_dir / "water_timers.json"
        self.clock = clock
        self.devices: dict[str, dict] = {d: {"auto": True, "skip": "", "timers": []} for d in DEVICES}
        self.changed = {d: 0 for d in DEVICES}  # the scheduler starts from a fresh baseline after an edit
        self._load()

    # ---- the file ---------------------------------------------------------------------------
    def _load(self) -> None:
        try:
            saved = json.loads(self._file.read_text(encoding="utf-8"))
            for d in DEVICES:
                got = saved[d]
                self.devices[d] = {"auto": bool(got["auto"]), "skip": str(got.get("skip", "")),
                                   "timers": [self._clean(t) for t in got["timers"]][:MAX_TIMERS]}
        except FileNotFoundError:
            pass
        except (OSError, ValueError, KeyError, TypeError):
            log.warning("water_timers.json is damaged: starting with no timers", exc_info=True)

    @staticmethod
    def _clean(t: dict) -> dict:
        start, end, days = check_timer(t["start"], t["end"], list(t["days"]))
        return {"id": str(t["id"]), "start": start, "end": end, "days": days, "on": bool(t["on"])}

    def _write(self) -> None:
        tmp = self._file.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.devices, indent=1), encoding="utf-8")
        tmp.replace(self._file)

    def _save(self, device: str) -> None:
        """An edit: write it, and tell the scheduler to start again from what is true now."""
        self.changed[device] += 1
        self._write()

    # ---- editing ----------------------------------------------------------------------------
    def _device(self, device: str) -> dict:
        if device not in DEVICES:
            raise BadTimer("Unknown device")
        return self.devices[device]

    def set_auto(self, device: str, auto: bool) -> None:
        self._device(device)["auto"] = auto
        self._save(device)

    def skip_today(self, device: str, skip: bool) -> None:
        self._device(device)["skip"] = self.clock().date().isoformat() if skip else ""
        self._write()  # not _save: a timer that is running now still stops on time

    def add(self, device: str, start: str, end: str, days: list[int], on: bool = True) -> dict:
        d = self._device(device)
        if len(d["timers"]) >= MAX_TIMERS:
            raise BadTimer(f"At most {MAX_TIMERS} timers")
        start, end, days = check_timer(start, end, days)
        timer = {"id": secrets.token_hex(3), "start": start, "end": end, "days": days, "on": on}
        d["timers"].append(timer)
        self._save(device)
        return timer

    def update(self, device: str, timer_id: str, start: str, end: str, days: list[int], on: bool) -> dict:
        d = self._device(device)
        start, end, days = check_timer(start, end, days)
        for i, t in enumerate(d["timers"]):
            if t["id"] == timer_id:
                d["timers"][i] = {"id": timer_id, "start": start, "end": end, "days": days, "on": on}
                self._save(device)
                return d["timers"][i]
        raise BadTimer("That timer no longer exists")

    def remove(self, device: str, timer_id: str) -> None:
        d = self._device(device)
        d["timers"] = [t for t in d["timers"] if t["id"] != timer_id]
        self._save(device)

    # ---- what they say ----------------------------------------------------------------------
    def running_now(self, device: str, at: datetime | None = None) -> bool:
        """Is a timer window open right now (Auto must be on)?"""
        d = self.devices[device]
        return d["auto"] and in_window(d["timers"], at or self.clock())

    def skipped_today(self, device: str, at: datetime | None = None) -> bool:
        return self.devices[device]["skip"] == (at or self.clock()).date().isoformat()

    def next_change(self, device: str, at: datetime | None = None) -> tuple[datetime, bool] | None:
        """The next start or stop in the coming 8 days, as (when, switching on?). None = nothing planned."""
        d, at = self.devices[device], (at or self.clock()).replace(second=0, microsecond=0)
        if not d["auto"]:
            return None
        edges = set()
        for day in range(9):
            base = (at + timedelta(days=day)).replace(hour=0, minute=0)
            for t in d["timers"]:
                for key in ("start", "end"):
                    when = base + timedelta(minutes=minutes(t[key]))
                    if when > at:
                        edges.add(when)
        for when in sorted(edges):
            now_on, before = in_window(d["timers"], when), in_window(d["timers"], when - timedelta(minutes=1))
            if now_on != before:
                if now_on and self.skipped_today(device, when):
                    continue  # this start is skipped
                return when, now_on
        return None

    def describe_next(self, device: str, at: datetime | None = None) -> str | None:
        change = self.next_change(device, at)
        if not change:
            return None
        when, on = change
        today = (at or self.clock()).date()
        day = "today" if when.date() == today else "tomorrow" if when.date() == today + timedelta(days=1) else DAY_NAMES[when.weekday()]
        word = WORD[device][0 if on else 1]
        return f"{word} {day} {when:%H:%M}"

    def view(self, device: str) -> dict:
        d = self.devices[device]
        return {"auto": d["auto"], "skipToday": self.skipped_today(device), "timers": d["timers"], "next": self.describe_next(device),
                "runningNow": self.running_now(device)}


class WaterScheduler:
    """Looks at the clock every few seconds and sends the start and stop commands."""

    def __init__(self, plant, timers: WaterTimers) -> None:
        self.plant, self.timers = plant, timers
        self._last: dict[str, bool] = {}
        self._seen = dict(timers.changed)
        self._pending: dict[str, tuple[bool, float]] = {}

    async def run(self) -> None:
        while True:
            try:
                await self.step()
            except Exception:  # the timer must keep running whatever happens
                log.warning("Water timer step failed", exc_info=True)
            await asyncio.sleep(TICK_S)

    def _refuse(self, device: str, on: bool) -> str | None:
        state = self.plant.state
        if not on:
            return None
        if device == "pump" and state.pump_trip:
            return "the pump has tripped"
        if device == "pump" and state.sump_low:
            return "the sump level is low"
        return None

    async def step(self, now: datetime | None = None) -> None:
        now = now or self.timers.clock()
        for device in DEVICES:
            window = self.timers.running_now(device, now)
            if self._seen[device] != self.timers.changed[device] or device not in self._last:
                # first look, or the timers were edited: start from what is true now, switch nothing
                self._seen[device] = self.timers.changed[device]
                self._last[device] = window
                self._pending.pop(device, None)
                continue
            if window != self._last[device]:
                self._last[device] = window
                if window and self.timers.skipped_today(device, now):
                    audit.add("command", f"Schedule: {device} start skipped (Skip today)", "Schedule")
                else:
                    self._pending[device] = (window, time.monotonic())
            if device in self._pending:
                await self._send(device)

    async def _send(self, device: str) -> None:
        on, since = self._pending[device]
        word = WORD[device][0 if on else 1]
        why = self._refuse(device, on)
        if why:
            del self._pending[device]
            audit.add("command", f"Schedule: {device} {word} skipped, {why}", "Schedule")
            log.warning("Timer: %s %s skipped, %s", device, word, why)
            return
        try:
            await self.plant.send(COMMAND_OF[device], on, Operator("Schedule"))
        except (SourceError, CommandNotSupported) as exc:
            if time.monotonic() - since > RETRY_FOR_S:
                del self._pending[device]
                audit.add("command", f"Schedule: {device} {word} not sent ({exc})", "Schedule")
                log.warning("Timer: %s %s not sent: %s", device, word, exc)
            return
        del self._pending[device]
        audit.add("command", f"Schedule: {device} {word} by timer", "Schedule")
