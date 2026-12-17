"""Shared test setup: nothing here touches AWS, a PLC or the real saved settings and keys."""
import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import create_app
from app.services.accounts import Accounts
from app.services.settings_store import SettingsStore


class MemoryVault:
    """Stands in for Windows Credential Manager."""

    def __init__(self):
        self.saved = {}

    def get_password(self, service, name):
        return self.saved.get((service, name))

    def set_password(self, service, name, value):
        self.saved[service, name] = value

    def delete_password(self, service, name):
        del self.saved[service, name]


@pytest.fixture
def store(tmp_path):
    return SettingsStore(tmp_path, MemoryVault())


@pytest.fixture
def logins(tmp_path):
    return Accounts(tmp_path, MemoryVault())


@pytest.fixture
def stranger(store, logins, tmp_path):
    """Nobody is logged in."""
    with TestClient(create_app(Config(_env_file=None, data_dir=tmp_path, record=False), store, logins), base_url="http://localhost") as c:
        yield c


@pytest.fixture
def client(stranger):
    """Logged in as admin."""
    stranger.headers["X-Session"] = stranger.post("/api/login/setup", json={"name": "Admin", "pin": "482915"}).json()["token"]
    return stranger
