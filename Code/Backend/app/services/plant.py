"""
PlantService: reads the chosen data source in the background and sends commands to it.

Sources are blocking, so every call runs in a worker thread and the API stays responsive.
"""
from __future__ import annotations

import asyncio
import logging
import secrets
import socket
import time
from pathlib import Path

from app.config import Config
from app.services import developer
from app.services.accounts import Operator
from app.services.live_state import LiveState
from app.services.settings_store import AlarmLimits, AppSettings, AwsKeys
from app.sources.aws_shadow import AwsNotConfigured, AwsShadowSource
from app.sources.aws_sign_in import AccessKeyReader, CertificateReader, ShadowReader
from app.sources.base import Command, CommandBy, PlantSource, SourceError
from app.sources.plc import PlcSource
from app.sources.simulator import SimulatedSource

log = logging.getLogger("nj.plant")

FIRST_READ_WAIT_S = 2.0  # start-up waits this long for the first values, then carries on without them
TEST_SEND_S = 60 * 60  # the developer's test mode switches itself off after this


def create_reader(settings: AppSettings, keys: AwsKeys | None) -> ShadowReader | None:
    """Build the AWS sign-in chosen in Settings. None = not filled in yet."""
    if settings.sign_in == "certificate":
        if not (settings.endpoint and settings.certificate_folder):
            return None
        return CertificateReader(settings.endpoint, settings.thing_name, Path(settings.certificate_folder))
    if keys is None:
        return None
    return AccessKeyReader(settings.region, settings.thing_name, keys.access_key_id, keys.secret_access_key)


def create_source(settings: AppSettings, keys: AwsKeys | None, config: Config) -> PlantSource:
    """Build the data source chosen in Settings."""
    if settings.source == "aws":
        try:
            reader = create_reader(settings, keys)
        except SourceError as exc:  # for example the certificate folder was moved
            return AwsNotConfigured(str(exc))
        return AwsShadowSource(reader, config.aws_poll_s) if reader else AwsNotConfigured()
    if settings.source == "plc":
        return PlcSource(config.plc_ip, config.plc_rack, config.plc_slot, config.log_data_db, config.plc_port, config.plc_data_db)
    return SimulatedSource()


class PlantService:
    def __init__(self, source: PlantSource, limits: AlarmLimits | None = None) -> None:
        self.limits = limits or AlarmLimits()
        self._use(source)
        self._task: asyncio.Task | None = None
        self._test_until = 0.0  # developer test: send although the PLC is offline, until this moment
        self._wake = asyncio.Event()  # set by a command: read again now instead of waiting

    def _use(self, source: PlantSource) -> None:
        self.source = source
        self.state = LiveState(source.name, source.stale_after_s, limits=self.limits)

    def set_limits(self, limits: AlarmLimits) -> None:
        """New minimums from Settings apply at once."""
        self.limits = self.state.limits = limits
        self.state.check_levels()

    async def start(self) -> None:
        self._task = asyncio.create_task(self._run(), name="plant-reader")
        for _ in range(int(FIRST_READ_WAIT_S / 0.05)):
            if self.state.snapshot or self.state.read_error:
                break
            await asyncio.sleep(0.05)

    async def stop(self) -> None:
        await self.set_test_send(False)
        if self._task:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
        await asyncio.to_thread(self.source.close)

    async def switch(self, source: PlantSource) -> None:
        """Change to another source while running. The old values are dropped, never mixed."""
        await self.stop()
        self._use(source)
        log.info("Data source: %s", source.name)
        await self.start()

    async def _run(self) -> None:
        while True:
            if self._test_until and time.monotonic() >= self._test_until:
                await self.set_test_send(False)
            await self.read_now()
            self._wake.clear()
            try:
                await asyncio.wait_for(self._wake.wait(), self.source.poll_interval_s)
            except TimeoutError:
                pass

    async def read_now(self) -> None:
        """Read once and store the result. A failure becomes the state's problem text."""
        source, state = self.source, self.state
        try:
            state.update(await asyncio.to_thread(source.read))
        except Exception as exc:  # the reader must keep running whatever happens
            known = isinstance(exc, SourceError)
            message = str(exc) if known else "Unexpected error while reading, see backend.log"
            if state.read_error != message:  # log each problem once, not on every read
                log.warning("%s: %s", source.name, message, exc_info=not known)
            state.read_error = message

    @property
    def test_send(self) -> bool:
        """The developer's test mode: commands go into the AWS shadow although the PLC is not sending."""
        return self.source.name == "aws" and time.monotonic() < self._test_until

    async def set_test_send(self, on: bool) -> None:
        """Off (by the developer, after an hour, or when the server stops) also empties the waiting commands."""
        was = self._test_until > 0
        self._test_until = time.monotonic() + TEST_SEND_S if on else 0.0
        if not on and was and self.source.name == "aws":
            try:
                await asyncio.to_thread(self.source.clear_waiting)
                log.info("Test sending off: the waiting commands in the shadow were removed")
            except SourceError as exc:
                log.warning("Test sending off, but the waiting commands could not be removed: %s", exc)

    async def send(self, command: Command, on: bool, who: Operator) -> None:
        """Send a command, then read back so the reply already shows the new request."""
        # Only the developer's own clicks use the test mode: not other users, not the timers.
        test = self.test_send and who.name == developer.NAME
        if not self.state.online and not test:
            raise SourceError("The PLC is offline, the command was not sent")
        by = CommandBy(who.name, socket.gethostname(), on, who.alarm, secrets.token_hex(4))
        if test:
            await asyncio.to_thread(self.source.send, command, on, by, True)
        else:
            await asyncio.to_thread(self.source.send, command, on, by)
        log.info("Command: %s %s by %s%s", command.value, "on" if on else "off", who.name, " (alarm, no PIN)" if who.alarm else "")
        if self.source.name != "aws":  # with AWS it comes back from the shadow, with the phones' commands
            self.state.by[command] = by
        await self.read_now()
        self._wake.set()
