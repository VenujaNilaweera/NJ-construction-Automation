"""Shared helpers for the route files."""
from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Header, HTTPException, Request

from app.db import audit
from app.services.accounts import Accounts, NotAllowed, Operator
from app.services.plant import PlantService
from app.services.settings_store import SettingsStore
from app.services.totals import Totals
from app.sources.base import Command, CommandNotSupported, SourceError


def note(logins: Accounts, token: str, kind: str, action: str) -> None:
    """Save to the activity log who is logged in here and what they did."""
    who = logins.look(token)[0] or "No login"
    audit.add(kind, action, who, logins.authorized_by(who))


def get_plant(request: Request) -> PlantService:
    return request.app.state.plant


def get_store(request: Request) -> SettingsStore:
    return request.app.state.store


def get_totals(request: Request) -> Totals:
    return request.app.state.totals


def get_logins(request: Request) -> Accounts:
    return request.app.state.logins


Logins = Annotated[Accounts, Depends(get_logins)]
def get_token(x_session: Annotated[str, Header()] = "") -> str:
    return x_session


Token = Annotated[str, Depends(get_token)]


def need_admin(logins: Logins, token: Token) -> Operator:
    return logins.admin(token)


Admin = Depends(need_admin)


def need_developer(logins: Logins, token: Token) -> Operator:
    return logins.developer(token)


Developer = Depends(need_developer)


def may_change_schedule(logins: Logins, token: Token) -> None:
    if not logins.may(logins.operator(token).name, "see", "schedule"):
        raise NotAllowed("Your account may not change the schedule")


Scheduler = Depends(may_change_schedule)
Plant = Annotated[PlantService, Depends(get_plant)]
DbTotals = Annotated[Totals, Depends(get_totals)]
Store = Annotated[SettingsStore, Depends(get_store)]


ITEM_OF = {Command.PUMP: "pump", Command.VALVE: "valve", Command.LIGHT_INDOOR: "lights", Command.LIGHT_OUTDOOR: "lights"}


async def send_command(plant: PlantService, logins: Accounts, token: str, command: Command, on: bool) -> None:
    """Every command of the API passes here: check the login, then send. 401 = log in first, 503 = the plant cannot be reached, 409 = this source cannot send commands."""
    who = logins.operator(token, quick=plant.state.quick(command, on), item=ITEM_OF[command])
    try:
        await plant.send(command, on, who)
    except SourceError as exc:
        raise HTTPException(503, str(exc)) from exc
    except CommandNotSupported as exc:
        raise HTTPException(409, str(exc)) from exc
