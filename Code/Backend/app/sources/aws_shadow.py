"""
Reads the plant values from the AWS IoT device shadow (classic shadow) and sends commands to it.

The PLC block CloudPublish writes this every 5 seconds, and at once when a status changes:

    {"state": {"reported": {
        "wc": 20,                  water meter total, litres
        "tk": 393, "sp": 265,      overhead tank and sump, raw analog values
        "m": [4220, 285, ...],     16 meter registers: V, A, Hz, PF (x10) per meter
        "pr": 1, "vo": 0,          pump output, garden valve output
        "li": 0, "lo": 0,          indoor and outdoor lights on
        "a_pump": 0,               pump trip alarm
        "pc": 1, "vc": 0,          pump and valve command
        "ci": 0, "co": 0 }}}       indoor and outdoor light command

The apps add two things to "reported". The PLC does not receive them and does not change them:
    "by_pc": {"u": "Venuja", "d": "OFFICE-PC", "v": 1, "a": 0, "n": "…"}   who sent the last pump command
    "app_off": {"u": "Venuja", "d": "Redmi", "n": "…"}                     someone shut down the app on a phone
    "logins": "…"                                                         see services/login_share.py

There are two ways to sign in: see aws_sign_in.py.
"""
from __future__ import annotations

import json
import time

from app.sources.aws_sign_in import ShadowReader
from app.sources.base import Command, CommandBy, CommandNotSupported, PlantSnapshot, SourceError

# After a command: read faster for a while, and wait this long for the PLC to take it.
FAST_POLL_S, FAST_POLL_FOR_S, COMMAND_TIMEOUT_S = 1.0, 15.0, 15.0


COMMAND_KEYS = {Command.PUMP: "pc", Command.VALVE: "vc", Command.LIGHT_INDOOR: "ci", Command.LIGHT_OUTDOOR: "co"}
# the keys the PLC reports what is really switched with
STATE_KEYS = {Command.PUMP: "pr", Command.VALVE: "vo", Command.LIGHT_INDOOR: "li", Command.LIGHT_OUTDOOR: "lo"}


def parse_by(shadow: dict) -> dict[Command, CommandBy]:
    """Who sent the last command. A damaged note is left out: it must never stop the plant values."""
    found = {}
    for command, key in COMMAND_KEYS.items():
        try:
            note = shadow["state"]["reported"][f"by_{key}"]
            found[command] = CommandBy(str(note["u"])[:20], str(note["d"])[:40], bool(note["v"]), bool(note["a"]),
                                       str(note["n"])[:20], float(shadow["metadata"]["reported"][f"by_{key}"]["n"]["timestamp"]))
        except (KeyError, TypeError, ValueError):
            continue
    return found


def parse_phone_off(shadow: dict) -> CommandBy | None:
    try:
        note = shadow["state"]["reported"]["app_off"]
        return CommandBy(str(note["u"])[:20], str(note["d"])[:40], False, id=str(note["n"])[:20],
                         at=float(shadow["metadata"]["reported"]["app_off"]["n"]["timestamp"]))
    except (KeyError, TypeError, ValueError):
        return None


def parse_shadow(shadow: dict, latency_ms: float = 0.0) -> PlantSnapshot:
    """Turn a shadow document into a PlantSnapshot."""
    try:
        values = shadow["state"]["reported"]
        registers = [int(v) for v in values["m"]]
        if len(registers) != 16:
            raise ValueError("expected 16 meter values")
        on = {
            # The motor output %Q0.1 needs the pump command, so "pr" without the command is not a running pump.
            Command.PUMP: bool(values["pr"]) and bool(values.get("pc", 1)),
            Command.VALVE: bool(values["vo"]),
            Command.LIGHT_INDOOR: bool(values["li"]),
            Command.LIGHT_OUTDOOR: bool(values["lo"]),
        }
        # AWS stamps each value when the PLC reports it. Both times are from AWS, so the
        # age is right even if this PC's clock is wrong.
        measured_at = float(shadow["metadata"]["reported"]["wc"]["timestamp"])
        return PlantSnapshot(
            registers=registers,
            on=on,
            requested={command: bool(values[key]) for command, key in COMMAND_KEYS.items() if key in values},
            pump_trip=bool(values["a_pump"]),
            meters_ok=int(values.get("mb", 15)) & 15,  # missing = an older PLC program: all taken as good
            water_total_l=int(values["wc"]),
            tank_raw=int(values["tk"]),
            sump_raw=int(values["sp"]),
            latency_ms=latency_ms,
            measured_at=measured_at,
            age_s=max(0.0, float(shadow["timestamp"]) - measured_at),
            by=parse_by(shadow),
            phone_off=parse_phone_off(shadow),
            logins=values.get("logins") if isinstance(values.get("logins"), str) else None,
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise SourceError("AWS answered, but the shadow has no valid plant data. Is the PLC publishing?") from exc


class AwsShadowSource:
    name = "aws"
    stale_after_s = 20.0  # the PLC publishes every 5 s, so this is several missed messages

    def __init__(self, reader: ShadowReader, poll_interval_s: float = 5.0) -> None:
        self.reader = reader
        self._normal_poll_s = poll_interval_s
        self._last_sent_at = float("-inf")
        self._waiting: dict[Command, tuple[bool, float]] = {}  # sent, not yet taken by the PLC: (value, when)
        self._plc_reports_commands = False

    @property
    def poll_interval_s(self) -> float:
        return FAST_POLL_S if time.monotonic() - self._last_sent_at < FAST_POLL_FOR_S else self._normal_poll_s

    def read(self) -> PlantSnapshot:
        started = time.perf_counter()
        document = self.reader.fetch()
        snapshot = parse_shadow(json.loads(document), (time.perf_counter() - started) * 1000)
        self._plc_reports_commands = len(snapshot.requested) == len(COMMAND_KEYS)
        for command, (on, sent_at) in list(self._waiting.items()):
            if snapshot.requested.get(command) == on or time.monotonic() - sent_at > COMMAND_TIMEOUT_S:
                self._waiting.pop(command, None)     # the PLC took it, or did not answer
            else:
                snapshot.requested[command] = on     # still on its way: the screen shows "Turning on..."
        return snapshot

    def report(self, values: dict) -> None:
        """Add something to "reported". The PLC is not told."""
        self.reader.update(json.dumps({"state": {"reported": values}}))

    def send(self, command: Command, on: bool, by: CommandBy, test: bool = False) -> None:
        """
        Ask for a change in the shadow's "desired" part. AWS passes it to the PLC at once. The PLC clears
        "desired" with every message it publishes, so an old command can never run later by surprise.
        """
        if not self._plc_reports_commands and not test:
            raise CommandNotSupported("The PLC program does not support commands yet")
        key = COMMAND_KEYS[command]
        note = {"u": by.user, "d": by.device, "v": int(on), "a": int(by.alarm), "n": by.id}
        reported: dict = {f"by_{key}": note}
        if test:
            # Developer test with no PLC: keep the other waiting commands, and also write the values as if a device had
            # done it, so the shadow and the switches change. They are pretend; the PLC overwrites them when it is back.
            desired: dict = {key: int(on)}
            reported |= {key: int(on), STATE_KEYS[command]: int(on)}
        else:
            desired = {k: None for k in COMMAND_KEYS.values()}  # None removes any other waiting command
            desired[key] = int(on)
        self.reader.update(json.dumps({"state": {"desired": desired, "reported": reported}}))
        self._waiting[command] = (on, time.monotonic())
        self._last_sent_at = time.monotonic()

    def clear_waiting(self) -> None:
        """Remove every command still waiting in the shadow, so nothing runs later by surprise."""
        self.reader.update(json.dumps({"state": {"desired": None}}))

    def close(self) -> None:
        self.reader.close()


class AwsNotConfigured:
    """Stands in for AwsShadowSource while the AWS settings are missing or wrong."""

    name = "aws"
    poll_interval_s = 5.0
    stale_after_s = 20.0

    def __init__(self, problem: str = "AWS is not set up. Open Settings to connect it.") -> None:
        self._problem = problem

    def read(self) -> PlantSnapshot:
        raise SourceError(self._problem)

    def send(self, command: Command, on: bool, by: CommandBy) -> None:
        raise CommandNotSupported(self._problem)

    def close(self) -> None:
        pass
