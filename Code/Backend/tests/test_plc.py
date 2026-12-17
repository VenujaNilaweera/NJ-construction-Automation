"""The direct PLC source against a local snap7 server that pretends to be the S7-1200."""
import struct

import pytest

snap7 = pytest.importorskip("snap7")

from snap7.type import SrvArea, WordLen  # noqa: E402

from app.sources.base import CommandBy, Command  # noqa: E402
from app.sources.plc import PlcSource, parse_block  # noqa: E402

PORT, DB = 11102, 5


@pytest.fixture
def plc():
    data = bytearray(100)
    data[54:86] = struct.pack(">16h", *range(1000, 1016))  # LOG_Data.Reg starts at byte 54
    server = snap7.Server(log=False)
    server.register_area(SrvArea.PE, 0, bytearray([0b0000_0010]))  # %I0.1 pump feedback
    server.register_area(SrvArea.PA, 0, bytearray(1))
    server.register_area(SrvArea.MK, 0, bytearray([0b0100_0000, 0]))  # %M0.6 trip alarm
    server.register_area(SrvArea.DB, DB, data)
    server.start(tcp_port=PORT)
    source = PlcSource("127.0.0.1", 0, 1, DB, PORT)
    yield source
    source.close()
    server.stop()


def test_read(plc):
    values = plc.read()
    assert values.registers == list(range(1000, 1016))
    assert values.on[Command.PUMP] and not values.requested[Command.PUMP] and values.pump_trip


def test_command_writes_one_bit_only(plc, monkeypatch):
    """%M0.2 as a BIT write, so the trip alarm in the same byte is safe. (The test server itself ignores the bit index.)"""
    sent = []
    monkeypatch.setattr(plc._client, "write_area", lambda *args: sent.append(args))
    plc.send(Command.PUMP, True, CommandBy("Venuja", "PC", True))
    (_, _, start, value, word_len), = sent
    assert (start, bytes(value), word_len) == (2, b"\x01", WordLen.Bit)


def block(**changes) -> bytes:
    """AllDataPoints as the PLC holds it: pump running, valve open, pump command on."""
    values = {"water": 531, "tank": 393, "sump": 265, "flags44": 0b0010_0011, "flags45": 0, "link": 15} | changes
    return struct.pack(">3i16hBBB", values["water"], values["tank"], values["sump"], *range(2000, 2016),
                       values["flags44"], values["flags45"], values["link"])


def test_the_whole_data_block_is_decoded():
    got = parse_block(block(flags44=0b0111_0011, flags45=1, link=14))
    assert (got.water_total_l, got.tank_raw, got.sump_raw, got.registers[0], got.meters_ok) == (531, 393, 265, 2000, 14)
    assert got.on[Command.PUMP] and got.on[Command.VALVE] and not got.on[Command.LIGHT_INDOOR] and got.pump_trip
    assert got.requested == {Command.PUMP: True, Command.VALVE: True, Command.LIGHT_INDOOR: False, Command.LIGHT_OUTDOOR: True}
    assert not parse_block(block(flags44=0b0000_0001)).on[Command.PUMP]  # feedback without a command is not a running pump
    with pytest.raises(ValueError):
        parse_block(block(link=200))


def test_direct_mode_reads_the_block_when_the_plc_has_it():
    server = snap7.Server(log=False)
    server.register_area(SrvArea.DB, 100, bytearray(block()))
    server.start(tcp_port=PORT + 1)
    source = PlcSource("127.0.0.1", 0, 1, DB, PORT + 1, data_db=100)
    try:
        got = source.read()
        assert (got.water_total_l, got.tank_raw, got.sump_raw, got.meters_ok) == (531, 393, 265, 15)
    finally:
        source.close()
        server.stop()
