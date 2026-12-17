"""
Today / yesterday / month figures, remembered for half a minute: the screens ask every second,
the database should not be asked that often. A database problem gives None, not an error.
"""
from __future__ import annotations

import logging
import time
from typing import Any, Callable

from app.domain import history

log = logging.getLogger("nj.totals")
KEEP_S = 30.0


class Totals:
    def __init__(self, enabled: bool) -> None:
        self.enabled = enabled
        self._cache: dict[str, tuple[float, Any]] = {}

    def _get(self, name: str, build: Callable[[], Any]) -> Any:
        if not self.enabled:
            return None
        saved = self._cache.get(name)
        if saved and time.monotonic() - saved[0] < KEEP_S:
            return saved[1]
        try:
            value = build()
        except Exception:
            log.warning("Cannot read %s from the database", name, exc_info=True)
            value = None
        self._cache[name] = (time.monotonic(), value)
        return value

    def clear(self) -> None:
        """Forget what was remembered, so the next screen read asks the database again."""
        self._cache.clear()

    def water(self) -> dict[str, float | None] | None:
        return self._get("water", history.water_periods)

    def energy(self) -> list[dict] | None:
        return self._get("energy", history.energy_periods)
