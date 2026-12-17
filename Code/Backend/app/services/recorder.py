"""Writes the readings and the log to MySQL while the backend is running."""
import asyncio
import logging
from datetime import datetime

from app.db import audit, records
from app.domain.levels import FULL_RAW, TANK_HEIGHT_M, fill_level
from app.sources.base import Command

log = logging.getLogger("nj.recorder")

MIN_SAMPLES = 30  # a minute seen for less than about half of it is not saved
SAVED_METERS = ("ceb", "gen", "ac", "solar", "car")
EQUIPMENT = {
    Command.PUMP: "Water pump",
    Command.VALVE: "Garden valve",
    Command.LIGHT_INDOOR: "Indoor lights",
    Command.LIGHT_OUTDOOR: "Outdoor lights",
}


SAME_ACTION_S = 60  # a change this soon after a command was done by that command


def who(by):
    return f"{by.user} · {by.device}" + (" · alarm, no PIN" if by.alarm else "")


class Recorder:
    def __init__(self, plant, accounts=None):
        self.plant = plant
        self.accounts = accounts   # to note which admin allowed the person
        self.last = {}            # name -> on/off at the last look
        self.minute = None         # the clock minute being collected
        self.samples = []          # this minute's (volts, amps, hz, kva, kw) of each meter
        self.values = None         # the last plant values seen in this minute
        self.commands = {}         # equipment -> id of the last command saved
        self.failing = False

    async def run(self):
        """Look at the plant every second."""
        while True:
            try:
                await asyncio.to_thread(self.record)
                self.failing = False
            except Exception:
                if not self.failing:  # say it once, not every second
                    log.warning("Cannot write to the database", exc_info=True)
                self.failing = True
            await asyncio.sleep(1)

    def record(self):
        state = self.plant.state
        # Only real, current values are saved: never simulation, never old data.
        if state.source == "simulation" or not state.online:
            return
        values = state.snapshot
        now = datetime.now()

        # The log: one row each time something changes.
        for name, active in (("Water pump trip", values.pump_trip), ("Water sump low level", state.sump_low),
                             ("Overhead tank low level", state.tank_low), ("Solar failure", state.solar_failed)):
            self.log_change(now, "alarm", name, active, "Alarm", "Normal")
        for command, name in EQUIPMENT.items():
            by = state.by.get(command)
            if by and audit.ready():
                self.log_command(name, by)
            mine = by and by.on == values.on[command] and -5 <= values.measured_at - by.at <= SAME_ACTION_S
            self.log_change(now, "equipment", name, values.on[command], "On", "Off", who(by) if mine else "Not from an app")

        # The readings: one row per clock minute, the average of what was seen during it.
        minute = now.replace(second=0, microsecond=0)
        if minute != self.minute:
            finished, samples, last_values = self.minute, self.samples, self.values
            self.minute, self.samples = minute, []  # move on first: a failed save must not block the next minutes
            if len(samples) >= MIN_SAMPLES:
                self.save_readings(finished, samples, last_values)
        self.values = values
        self.samples.append([self.numbers(state.meters[name].values) if state.meters[name].ok else None for name in SAVED_METERS])

    @staticmethod
    def numbers(m):
        return (m.volts, m.amps, m.hz, m.power.kva, m.power.kw)

    def log_command(self, name, by):
        """One line for every button press, also when the equipment did not follow."""
        if self.commands.get(name) == (by.id, by.at):
            return
        at = datetime.fromtimestamp(int(by.at))
        action = f"{name} {'ON' if by.on else 'OFF'}" + (" (alarm, no PIN)" if by.alarm else "")
        if not audit.command_saved(at, action):  # already saved before a restart?
            allowed = "Alarm rule" if by.alarm else self.accounts.authorized_by(by.user) if self.accounts else ""
            audit.add("command", action, by.user, allowed, by.device, at)
        self.commands[name] = (by.id, by.at)

    def log_change(self, now, kind, name, active, on_text, off_text, done_by=None):
        if name not in self.last:  # first look: continue from what the database says
            self.last[name] = records.last_state(name) == on_text
        if active != self.last[name]:
            records.save_event(now, kind, name, on_text if active else off_text, done_by)
            self.last[name] = active

    @staticmethod
    def save_readings(at, samples, values):
        meters = []
        for i, name in enumerate(SAVED_METERS):
            seen = [sample[i] for sample in samples if sample[i] is not None]
            if not seen or len(seen) * 2 < len(samples):  # lost for most of this minute: nothing is made up for it
                continue
            volts, amps, hz, kva, kw = (sum(c) / len(c) for c in zip(*seen))
            pf = abs(kw) / kva if kva else 0.0  # power factor of the whole minute: kW / kVA, not an average of factors
            meters.append((name, *(round(v, 4) for v in (volts, amps, hz, pf, kw))))

        tank = None if values.tank_raw is None else fill_level(values.tank_raw, FULL_RAW["tank"]) * TANK_HEIGHT_M
        sump = None if values.sump_raw is None else fill_level(values.sump_raw, FULL_RAW["sump"]) * 100
        on = values.on
        site = (values.water_total_l, tank, sump, on[Command.PUMP], on[Command.VALVE],
                on[Command.LIGHT_INDOOR], on[Command.LIGHT_OUTDOOR])
        records.save_readings(at, meters, site)
