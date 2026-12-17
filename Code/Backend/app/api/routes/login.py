"""Log in, log out, manage users and read the activity log. The rules are in services/accounts.py."""
from __future__ import annotations

from datetime import datetime, timedelta

from fastapi import APIRouter, Response
from pydantic import BaseModel, SecretStr

from app.api.deps import Logins, Plant, Store, Token, note
from app.db import audit
from app.domain.xlsx import MIME, Sheet, workbook
from app.services.accounts import LoginRefused, NotAllowed
from app.services.login_share import make_phone_file
from app.sources.base import Command

router = APIRouter(prefix="/api/login", tags=["login"])


class LoginIn(BaseModel):
    name: str
    pin: SecretStr


class UserIn(BaseModel):
    name: str
    pin: SecretStr = SecretStr("")   # empty = keep the present PIN
    admin: bool = False
    see: list[str] = []              # nothing is allowed unless it is ticked
    control: list[str] = []


class PinIn(BaseModel):
    pin: SecretStr
    newPin: SecretStr


@router.get("")
def status(logins: Logins, token: Token, plant: Plant) -> dict:
    """Asked all the time by the screens: it does not extend the login."""
    name, active = logins.look(token)
    return {"setupNeeded": logins.setup_needed, "damaged": logins.damaged, "user": name if active else None,
            "lastUser": name, "admin": bool(active and (logins.is_developer(token) or logins.users[name]["admin"])),
            "developer": logins.is_developer(token),
            "see": logins.rights(name, "see") if name else [], "control": logins.rights(name, "control") if name else [],
            "alarm": plant.state.quick(Command.PUMP, False)}


@router.post("/setup")
def setup(body: LoginIn, logins: Logins) -> dict:
    """The very first admin. Refused as soon as one user exists."""
    pin = body.pin.get_secret_value()
    logins.setup(body.name, pin)
    token = logins.login(body.name, pin)
    note(logins, token, "user", f"Created the first admin {body.name.strip()}")
    return {"token": token}


@router.post("")
def login(body: LoginIn, logins: Logins) -> dict:
    try:
        token = logins.login(body.name, body.pin.get_secret_value())
    except LoginRefused:
        audit.add("login", "Wrong username or PIN", body.name.strip()[:20] or "?")
        raise
    note(logins, token, "login", "Logged in")
    return {"token": token}


@router.post("/logout")
def logout(logins: Logins, token: Token) -> dict:
    logins.logout(token)
    return {"ok": True}


@router.post("/touch")
def touch(logins: Logins, token: Token) -> dict:
    logins.touch(token)
    return {"ok": True}


@router.post("/pin")
def change_own_pin(body: PinIn, logins: Logins, token: Token) -> dict:
    who = logins.operator(token)
    if logins.is_developer(token):
        raise NotAllowed("The developer password is changed with make_developer_login.py, not here")
    logins.verify(who.name, body.pin.get_secret_value())
    new = body.newPin.get_secret_value()
    logins.set_user(who.name, new, logins.users[who.name]["admin"], logins.rights(who.name, "see"), logins.rights(who.name, "control"))
    token = logins.login(who.name, new)
    note(logins, token, "user", "Changed own PIN")
    return {"token": token}


@router.get("/users")
def users(logins: Logins, token: Token) -> list[dict]:
    logins.admin(token)
    return [{"name": n, "admin": u["admin"], "see": logins.rights(n, "see"), "control": logins.rights(n, "control")} for n, u in logins.users.items()]


@router.post("/users")
def save_user(body: UserIn, logins: Logins, token: Token) -> dict:
    """Add a user, or change what one may do."""
    admin = logins.admin(token)
    name, pin = body.name.strip(), body.pin.get_secret_value() or None
    verb = "Changed" if any(n.lower() == name.lower() for n in logins.users) else "Added"
    logins.set_user(name, pin, body.admin, body.see, body.control, by=admin.name)
    rights = "admin" if body.admin else f"sees {', '.join(logins.rights(name, 'see')) or 'alarms'}; controls {', '.join(logins.rights(name, 'control')) or 'nothing'}"
    note(logins, token, "user", f"{verb} user {name}: {rights}" + ("; new PIN" if pin and verb == "Changed" else ""))
    return {"ok": True}


@router.delete("/users/{name}")
def remove_user(name: str, logins: Logins, token: Token) -> dict:
    logins.admin(token)
    logins.remove_user(name)
    note(logins, token, "user", f"Removed user {name}")
    return {"ok": True}


@router.post("/phone-file")
def phone_file(logins: Logins, store: Store, token: Token) -> dict:
    """Write the connection file for the phones on this PC. Its content is never sent through the API."""
    logins.admin(token)
    settings = store.load()
    if settings.sign_in != "certificate" or not settings.certificate_folder:
        raise LoginRefused("First connect with an AWS certificate, under Connection")
    try:
        path = str(make_phone_file(logins, settings))
        note(logins, token, "settings", "Made the phone connection file")
        return {"path": path}
    except (OSError, StopIteration) as exc:
        raise LoginRefused("The certificate files were not found") from exc


@router.get("/activity")
def activity(logins: Logins, token: Token) -> dict:
    """Newest first. `ready` False: Database/04_activity_log.sql has not been run yet."""
    logins.admin(token)
    return {"ready": audit.ready(), "items": [
        {"id": r["id"], "when": f"{r['happened_at']:%d %b · %H:%M:%S}", "kind": r["kind"], "action": r["action"],
         "who": r["who"], "authorizedBy": r["authorized_by"], "device": r["device"]} for r in audit.latest()]}


@router.get("/activity/report")
def activity_report(logins: Logins, token: Token) -> Response:
    """The last year as an Excel file."""
    logins.admin(token)
    rows = [[r["happened_at"], r["kind"], r["action"], r["who"], r["authorized_by"], r["device"]]
            for r in audit.between(None, datetime.now() - timedelta(days=365), datetime.now() + timedelta(days=1))]
    sheet = Sheet("Activity", ["Time", "Type", "What", "By", "Authorized by", "Device"], rows, [20, 10, 70, 18, 18, 24])
    return Response(workbook([sheet]), media_type=MIME)
