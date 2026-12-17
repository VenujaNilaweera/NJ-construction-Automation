"""
Reads and commands the S7-1200 directly over the site network (S7 protocol, TCP port 102).

It reads the data block AllDataPoints (see tags.py): meters, water meter, tank, sump, states, commands and the meter link in one
read. A PLC without that block still works the old way (bits and LOG_Data), without water, tank and sump.

PLC settings this needs (TIA Portal, once):
    1. CPU properties > Protection & Security > Connection mechanisms:
       tick "Permit access with PUT/GET communication from remote partner".
    2. Data blocks AllDataPoints and LOG_Data > Properties > Attributes: untick "Optimized block access".
    3. Download the hardware configuration and the program.
"""
from __future__ import annotations

import struct
import threading
import time

from app.sources import tags
from app.sources.base import Command, CommandBy, PlantSnapshot, SourceError
from app.sources.tags import Area


def parse_block(data: bytes, latency_ms: float = 0.0) -> PlantSnapshot:
    """The 47 bytes of AllDataPoints. ValueError when they cannot be that block."""
    if len(data) < tags.DATA_BLOCK_SIZE or data[46] > 15:
        raise ValueError("not the AllDataPoints block")
    water, tank, sump, *registers = struct.unpack_from(">3i16h", data, 0)  # S7 numbers are big-endian
    flag = lambda byte, bit: bool(data[byte] >> bit & 1)  # noqa: E731
    pump_cmd = flag(44, 5)
    return PlantSnapshot(
        registers=registers,
        on={Command.PUMP: flag(44, 0) and pump_cmd, Command.VALVE: flag(44, 1),  # as with AWS: no command, no running pump
            Command.LIGHT_INDOOR: flag(44, 2), Command.LIGHT_OUTDOOR: flag(44, 3)},
        requested={Command.PUMP: pump_cmd, Command.VALVE: flag(44, 6), Command.LIGHT_INDOOR: flag(44, 7),
                   Command.LIGHT_OUTDOOR: flag(45, 0)},
        pump_trip=flag(44, 4), water_total_l=water, tank_raw=tank, sump_raw=sump, meters_ok=data[46], latency_ms=latency_ms,
    )


def bytes_needed(area: Area) -> int:
    """How many bytes of an area to read so every tag in that area is included."""
    return max((t.byte + 1 for t in tags.ALL_BITS if t.area == area), default=0)


class PlcSource:
    name = "plc"
    poll_interval_s = 1.0
    stale_after_s = 5.0

    def __init__(self, ip: str, rack: int, slot: int, log_data_db: int, port: int = 102, data_db: int = 0) -> None:
        import snap7  # only needed for this source

        self._client = snap7.Client()
        self._address = (ip, rack, slot, port)
        self._db = log_data_db
        self._data_db = data_db          # AllDataPoints; 0 = do not look for it
        self._look_again_at = 0.0        # when the block was not there: try again later
        self._lock = threading.Lock()  # a snap7 client must not be used by two threads at once

    def _connect(self) -> None:
        if not self._client.get_connected():
            self._client.connect(*self._address)

    def _disconnect(self) -> None:
        try:
            self._client.disconnect()
        except Exception:  # already closed
            pass

    def _read_block(self) -> PlantSnapshot | None:
        """The whole AllDataPoints block, or None when the PLC does not have it."""
        if not self._data_db or time.monotonic() < self._look_again_at:
            return None
        started = time.perf_counter()
        with self._lock:
            try:
                self._connect()
                data = self._client.db_read(self._data_db, 0, tags.DATA_BLOCK_SIZE)
                return parse_block(bytes(data), (time.perf_counter() - started) * 1000)
            except Exception:  # no such block (or the PLC is gone: the plain read below then says so)
                self._disconnect()
                self._look_again_at = time.monotonic() + 30
                return None

    def read(self) -> PlantSnapshot:
        snapshot = self._read_block()
        if snapshot is not None:
            return snapshot
        from snap7.type import Area as S7Area

        codes = {Area.INPUT: S7Area.PE, Area.OUTPUT: S7Area.PA, Area.MEMORY: S7Area.MK}
        started = time.perf_counter()
        with self._lock:
            try:
                self._connect()
                raw = {area: self._client.read_area(code, 0, 0, bytes_needed(area)) for area, code in codes.items()}
                data = self._client.db_read(self._db, tags.METER_REG_OFFSET, tags.METER_REG_COUNT * 2)
            except Exception as exc:  # snap7 raises several error types
                self._disconnect()    # reconnect on the next read
                raise SourceError(f"Cannot read the PLC at {self._address[0]}: {exc}") from exc

        def bit(tag: tags.BitTag) -> bool:
            return bool(raw[tag.area][tag.byte] >> tag.bit & 1)

        return PlantSnapshot(
            # S7 stores Int as 16-bit signed, big-endian (">h").
            registers=list(struct.unpack(f">{tags.METER_REG_COUNT}h", bytes(data))),
            on={command: bit(tag) for command, tag in tags.CONFIRMED.items()},
            requested={command: bit(tag) for command, tag in tags.REQUEST.items()},
            pump_trip=bit(tags.PUMP_TRIP_ALARM),
            latency_ms=(time.perf_counter() - started) * 1000,
        )

    def send(self, command: Command, on: bool, by: CommandBy) -> None:
        """
        Write the request flag. This is a true bit write (WordLen.Bit), so it cannot overwrite
        %M0.6, the trip alarm the PLC sets in the same byte.
        """
        from snap7.type import Area as S7Area, WordLen

        tag = tags.REQUEST[command]
        with self._lock:
            try:
                self._connect()
                self._client.write_area(S7Area.MK, 0, tag.byte * 8 + tag.bit, bytearray([int(on)]), WordLen.Bit)
            except Exception as exc:
                self._disconnect()
                raise SourceError(f"Cannot write {tag.address}: {exc}") from exc

    def close(self) -> None:
        with self._lock:
            self._disconnect()
