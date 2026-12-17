"""
Saves what the operator enters on the Settings screen.

    data source and AWS settings   settings.json in the data folder
    low-level alarm minimums       limits.json in the data folder
    AWS access keys                Windows Credential Manager (encrypted for this Windows user)

The keys are never written to a file, never logged and never sent back to the UI.
"""
from __future__ import annotations

import json
import logging
import os
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Literal, Protocol

import keyring

from app.sources.base import SourceName

SignIn = Literal["certificate", "access_key"]

log = logging.getLogger("nj.settings")


@dataclass(frozen=True)
class AppSettings:
    source: SourceName = "simulation"
    thing_name: str = "NJ-S7-1200"
    sign_in: SignIn = "certificate"
    # certificate sign-in
    endpoint: str = ""            # xxxxxxxx-ats.iot.ap-southeast-2.amazonaws.com
    certificate_folder: str = ""
    # access key sign-in
    region: str = "ap-southeast-2"


@dataclass(frozen=True)
class AlarmLimits:
    tank_min_m: float = 0.3       # overhead tank, metres of water
    sump_min_pct: float = 20.0    # sump, percent full


@dataclass(frozen=True)
class AwsKeys:
    access_key_id: str = field(repr=False)
    secret_access_key: str = field(repr=False)

    @property
    def masked_id(self) -> str:
        """'AKIA…WXYZ': enough to recognise the key."""
        return f"{self.access_key_id[:4]}…{self.access_key_id[-4:]}"


class KeyVault(Protocol):
    """The three keyring functions we use. Tests pass an in-memory version."""

    def get_password(self, service: str, name: str) -> str | None: ...
    def set_password(self, service: str, name: str, value: str) -> None: ...
    def delete_password(self, service: str, name: str) -> None: ...


class SettingsStore:
    _VAULT_ENTRY = ("NJ Automation", "aws-access-key")

    def __init__(self, data_dir: Path, vault: KeyVault = keyring) -> None:
        self.data_dir = data_dir
        self._file = data_dir / "settings.json"
        self._limits_file = data_dir / "limits.json"
        self._vault = vault

    def load(self) -> AppSettings:
        try:
            return AppSettings(**json.loads(self._file.read_text(encoding="utf-8")))
        except FileNotFoundError:
            return AppSettings()
        except (ValueError, TypeError):
            log.warning("%s is damaged, using the default settings", self._file)
            return AppSettings()

    def save(self, settings: AppSettings) -> None:
        self._write(self._file, asdict(settings))

    def load_limits(self) -> AlarmLimits:
        try:
            return AlarmLimits(**json.loads(self._limits_file.read_text(encoding="utf-8")))
        except FileNotFoundError:
            return AlarmLimits()
        except (ValueError, TypeError):
            log.warning("%s is damaged, using the default minimums", self._limits_file)
            return AlarmLimits()

    def save_limits(self, limits: AlarmLimits) -> None:
        self._write(self._limits_file, asdict(limits))

    @staticmethod
    def _write(path: Path, values: dict) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        # Write to a second file, then swap: a power cut cannot leave a half-written file.
        temporary = path.with_suffix(".tmp")
        temporary.write_text(json.dumps(values, indent=2), encoding="utf-8")
        os.replace(temporary, path)

    def load_keys(self) -> AwsKeys | None:
        saved = self._vault.get_password(*self._VAULT_ENTRY)
        return AwsKeys(**json.loads(saved)) if saved else None

    def save_keys(self, keys: AwsKeys) -> None:
        self._vault.set_password(*self._VAULT_ENTRY, json.dumps(asdict(keys)))

    def delete_keys(self) -> None:
        if self._vault.get_password(*self._VAULT_ENTRY):
            self._vault.delete_password(*self._VAULT_ENTRY)
