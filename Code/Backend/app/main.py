"""
NJ Automation backend: entry point.

Run it from the Backend folder:
    .venv\\Scripts\\python -m uvicorn app.main:app --port 8000

Every endpoint can be tried at http://localhost:8000/docs
"""
from __future__ import annotations

import asyncio
import logging
import os
import signal
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.routes import alarms, developer, energy, history, lights, login, maintenance, settings, system, water
from app.config import BACKEND_DIR, Config
from app.db import audit, size_limit
from app.db.database import DatabaseError
from app.services.accounts import Accounts, LoginRefused, LoginRequired, NotAllowed
from app.services import server_log
from app.services.login_share import LoginShare
from app.services.plant import PlantService, create_source
from app.services.recorder import Recorder
from app.services.settings_store import SettingsStore
from app.services.totals import Totals
from app.services.water_timers import WaterScheduler, WaterTimers

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(name)s: %(message)s")


FORCE_EXIT_S = 8.0


def stop_server() -> None:
    """Tell run_backend.bat not to start it again, then stop cleanly after the reply has gone out."""
    (BACKEND_DIR / "stop.flag").write_text("shut down from the app")
    asyncio.get_running_loop().call_later(0.8, signal.raise_signal, signal.SIGINT)
    # If something still holds it open, end it anyway: a half-stopped server would block the next start.
    last_resort = threading.Timer(FORCE_EXIT_S, os._exit, (0,))
    last_resort.daemon = True
    last_resort.start()


def restart_server() -> None:
    """Stop without stop.flag: run_backend.bat then starts the server again after a few seconds."""
    asyncio.get_running_loop().call_later(0.8, signal.raise_signal, signal.SIGINT)
    last_resort = threading.Timer(FORCE_EXIT_S, os._exit, (0,))
    last_resort.daemon = True
    last_resort.start()


def create_app(config: Config | None = None, store: SettingsStore | None = None, logins: Accounts | None = None) -> FastAPI:
    """Build the app. Tests pass their own config and store."""
    config = config or Config()
    store = store or SettingsStore(config.data_dir)
    logins = logins or Accounts(config.data_dir)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.config = config
        app.state.store = store
        app.state.logins = logins
        app.state.stop = stop_server
        app.state.restart = restart_server
        app.state.record = config.record
        audit.enabled = config.record
        if config.record:
            await asyncio.to_thread(server_log.started, config.data_dir)
        app.state.totals = Totals(enabled=config.record)
        app.state.timers = WaterTimers(config.data_dir)
        app.state.plant = PlantService(create_source(store.load(), store.load_keys(), config), store.load_limits())
        await app.state.plant.start()
        tasks = [asyncio.create_task(Recorder(app.state.plant, logins).run())] if config.record else []
        if config.record:
            tasks.append(asyncio.create_task(WaterScheduler(app.state.plant, app.state.timers).run()))
            tasks.append(asyncio.create_task(LoginShare(app.state.plant, logins, store).run()))
        if config.record and config.db_max_gb:
            tasks.append(asyncio.create_task(size_limit.keep_below(config.db_max_gb)))
        yield
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await app.state.plant.stop()

    app = FastAPI(title="NJ Automation API", version="0.2.0", lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=config.cors_origins,
                       allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Content-Type", "X-Session"])
    # Answer only requests addressed to this PC, so a web page cannot reach the API through a fake host name.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    for module in (energy, water, lights, alarms, history, login, maintenance, settings, system, developer):
        app.include_router(module.router)

    @app.exception_handler(DatabaseError)
    def database_problem(_: Request, error: Exception) -> JSONResponse:
        return JSONResponse({"detail": str(error)}, status_code=503)

    for kind, code in ((LoginRequired, 401), (NotAllowed, 403), (LoginRefused, 400)):
        app.add_exception_handler(kind, lambda _, error, code=code: JSONResponse({"detail": str(error)}, status_code=code))
    return app


app = create_app()
