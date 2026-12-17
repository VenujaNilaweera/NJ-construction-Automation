"""Developer test mode: send into the shadow although the PLC is offline."""
import asyncio

import pytest

from app.services.accounts import Operator
from app.services.plant import PlantService
from app.sources.base import Command, SourceError


class Shadow:
    name, stale_after_s, poll_interval_s = "aws", 20.0, 5.0

    def __init__(self):
        self.sent, self.cleared = [], 0

    def send(self, command, on, by, test=False):
        self.sent.append((command, on, by.user, test))

    def clear_waiting(self):
        self.cleared += 1

    def read(self):
        raise SourceError("The PLC has stopped sending data")

    def close(self):
        pass


def run(coro):
    return asyncio.run(coro)


def test_offline_commands_are_refused_until_the_developer_turns_the_test_on():
    shadow = Shadow()
    plant = PlantService(shadow)
    with pytest.raises(SourceError):
        run(plant.send(Command.PUMP, True, Operator("VenusDV")))
    run(plant.set_test_send(True))
    run(plant.send(Command.PUMP, True, Operator("VenusDV")))
    assert shadow.sent == [(Command.PUMP, True, "VenusDV", True)]
    for someone_else in ("Venuja", "Schedule"):   # other users and the timers still need the PLC online
        with pytest.raises(SourceError):
            run(plant.send(Command.PUMP, True, Operator(someone_else)))
    run(plant.set_test_send(False))
    assert shadow.cleared == 1   # nothing is left waiting for the PLC
    with pytest.raises(SourceError):
        run(plant.send(Command.PUMP, True, Operator("VenusDV")))


def test_test_mode_writes_reported_too_and_keeps_other_commands():
    import json

    from app.sources.aws_shadow import AwsShadowSource
    from app.sources.base import CommandBy

    written = []
    source = AwsShadowSource(type("R", (), {"update": lambda self, text: written.append(json.loads(text))})())
    source.send(Command.PUMP, True, CommandBy("VenusDV", "PC", True), True)
    state = written[0]["state"]
    assert state["desired"] == {"pc": 1}                      # nothing else is removed
    assert state["reported"]["pc"] == 1 and state["reported"]["pr"] == 1 and state["reported"]["by_pc"]["u"] == "VenusDV"
    source._plc_reports_commands = True
    source.send(Command.VALVE, True, CommandBy("Venuja", "PC", True))   # normal sending is unchanged
    state = written[1]["state"]
    assert state["desired"] == {"pc": None, "vc": 1, "ci": None, "co": None} and set(state["reported"]) == {"by_vc"}
