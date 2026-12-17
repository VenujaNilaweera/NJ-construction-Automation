"""
Start-up configuration: values a developer sets, not an operator.

Override any of them with an environment variable or a `.env` file in the Backend folder
(copy `.env.example`). The name is the field name in capitals with the `NJ_` prefix.

What an operator changes (data source, AWS connection) is in services/settings_store.py
and is edited on the Settings screen.
"""
from __future__ import annotations

import os
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Config(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="NJ_", env_file=BACKEND_DIR / ".env", extra="ignore")

    # Where the Settings screen's choices are saved (never the AWS keys, see settings_store.py).
    data_dir: Path = Path(os.environ.get("LOCALAPPDATA", BACKEND_DIR)) / "NJ Automation"

    # Save readings and the log to MySQL (app/db). Tests switch this off.
    record: bool = True
    # Size limit in GB (app/db/size_limit.py). 0 = never delete anything.
    db_max_gb: float = 0

    # AWS: how often to read the shadow. Each read is billed by AWS.
    aws_poll_s: float = 5.0

    # Direct PLC connection. S7-1200 is always rack 0, slot 1.
    plc_ip: str = "192.168.8.13"
    plc_rack: int = 0
    plc_slot: int = 1
    plc_port: int = 102
    log_data_db: int = 5  # number of the data block LOG_Data
    plc_data_db: int = 100  # number of the data block AllDataPoints (everything in one read); 0 = do not use it

    # Who may call the API: the desktop app and the development server.
    cors_origins: list[str] = ["app://ui", "http://localhost:3000"]
