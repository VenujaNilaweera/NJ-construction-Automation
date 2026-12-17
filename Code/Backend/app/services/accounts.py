"""
Logins: who may switch equipment and change settings.

    Look            this PC: no login. Phone: after the first login (Login.java)
    Switch          needs a login (username + PIN), locked again after 10 minutes without use
    Alarm           the action that answers a water alarm needs no login (domain/alarms.py: quick_action)
    Settings/users  needs an admin login

An admin chooses for each person what they may see and control. Admins may do everything; alarms are for everyone.

The check is here, in the backend. A changed screen or another program on this PC gets the same refusal.

users.json keeps only salted PBKDF2 hashes, never a PIN. It is sealed with a key from Windows Credential
Manager: an edited, copied or deleted file locks control, it never opens it (see reset() for the way back).
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
from dataclasses import dataclass
from pathlib import Path

import keyring
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

from app.services import developer

TIMEOUT_S = 10 * 60           # until the admin chooses another time (Settings > Security)
MAX_LOCK_MIN = 24 * 60        # the longest lock time an admin can set; 0 = never lock
MAX_FAILURES, LOCKED_S = 5, 5 * 60
ITERATIONS = 120_000          # the phone uses the same number (Login.java)
MAX_USERS = 15                # the list must fit in the AWS shadow
SEE = ("energy", "water", "lights", "history", "schedule")
CONTROL = {"pump": "water", "valve": "water", "lights": "lights"}  # what to switch -> the area it belongs to
NAME_RULE = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ._-]{1,19}")
NOBODY = "No login"
PIN_RULE = re.compile(r"[0-9]{6}")  # new PINs; logging in accepts what was set


class LoginRequired(Exception):
    """401: log in, then try again."""


class NotAllowed(Exception):
    """403: logged in, but not allowed."""


class LoginRefused(Exception):
    """400: wrong PIN, locked, or a wrong form field."""


@dataclass
class Session:
    name: str
    used_at: float
    dev: bool = False  # the developer login (services/developer.py), not a user of the list


@dataclass(frozen=True)
class Operator:
    """Who sends a command."""

    name: str
    alarm: bool = False  # not logged in; allowed because of an alarm


def hash_pin(pin: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, ITERATIONS)


def too_easy(pin: str) -> bool:
    steps = {int(b) - int(a) for a, b in zip(pin, pin[1:])}
    return len(steps) == 1 and steps <= {0, 1, -1}  # 111111, 123456, 654321


class Accounts:
    _VAULT_ENTRY = ("NJ Automation", "login-key")
    _STAMP_ENTRY = ("NJ Automation", "login-stamp")

    def __init__(self, data_dir: Path, vault=keyring, clock=time.monotonic) -> None:
        self._file = data_dir / "users.json"
        self._lock_file = data_dir / "lock_time.json"
        self._vault, self._clock = vault, clock
        self._lock = threading.RLock()
        self._sessions: dict[str, Session] = {}
        self._failures: dict[str, tuple[int, float]] = {}  # name -> (wrong PINs, time of the last one)
        self.server, self.version, self.users = "", 0, {}
        self.damaged = False
        self.timeout_s: float = self._load_timeout()
        self._load()

    # ---- how long a login lasts ----------------------------------------------------------------
    def _load_timeout(self) -> float:
        try:
            minutes = int(json.loads(self._lock_file.read_text(encoding="utf-8"))["minutes"])
            if 0 <= minutes <= MAX_LOCK_MIN:
                return minutes * 60.0 if minutes else 0.0
        except (OSError, ValueError, KeyError, TypeError):
            pass
        return float(TIMEOUT_S)

    @property
    def lock_minutes(self) -> int:
        """Minutes without use before a login locks. 0 = it stays until the user logs out."""
        return round(self.timeout_s / 60)

    def set_lock_minutes(self, minutes: int) -> None:
        if not 0 <= minutes <= MAX_LOCK_MIN:
            raise ValueError(f"Lock time must be 0 to {MAX_LOCK_MIN} minutes")
        with self._lock:
            self._lock_file.write_text(json.dumps({"minutes": minutes}), encoding="utf-8")
            self.timeout_s = minutes * 60.0

    # ---- the file ------------------------------------------------------------------------------
    def _seal(self, body: dict, key: str) -> str:
        return hmac.new(bytes.fromhex(key), json.dumps(body, sort_keys=True).encode(), hashlib.sha256).hexdigest()

    def _load(self) -> None:
        key = self._vault.get_password(*self._VAULT_ENTRY)
        if key is None and not self._file.exists():
            return  # first start: nobody has a login yet
        try:
            saved = json.loads(self._file.read_text(encoding="utf-8"))
            body = saved["body"]
            if key is None or not hmac.compare_digest(saved["seal"], self._seal(body, key)):
                raise ValueError("seal")
            self.server, self.version, self.users = body["server"], body["version"], body["users"]
        except (OSError, ValueError, KeyError, TypeError):
            self.damaged = True

    def _save(self, users: dict) -> None:
        key = self._vault.get_password(*self._VAULT_ENTRY)
        if key is None:
            key = secrets.token_hex(32)
            self._vault.set_password(*self._VAULT_ENTRY, key)
        body = {"server": self.server or secrets.token_hex(8), "version": max(self.version + 1, int(time.time())), "users": users}
        self._file.parent.mkdir(parents=True, exist_ok=True)
        temporary = self._file.with_suffix(".tmp")
        temporary.write_text(json.dumps({"body": body, "seal": self._seal(body, key)}, indent=1), encoding="utf-8")
        os.replace(temporary, self._file)
        self.server, self.version, self.users = body["server"], body["version"], users

    def reset(self) -> None:
        """Start again without users. Only for `python -m app.reset_logins`, never from the API."""
        self._file.unlink(missing_ok=True)
        if self._vault.get_password(*self._VAULT_ENTRY):
            self._vault.delete_password(*self._VAULT_ENTRY)

    def stamp_key(self) -> ec.EllipticCurvePrivateKey:
        """The key only this server has. It signs the list for the phones. reset() keeps it, so the phones stay valid."""
        with self._lock:
            saved = self._vault.get_password(*self._STAMP_ENTRY)
            if saved is None:
                saved = ec.generate_private_key(ec.SECP256R1()).private_bytes(
                    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
                self._vault.set_password(*self._STAMP_ENTRY, saved)
            return serialization.load_pem_private_key(saved.encode(), None)

    # ---- users ---------------------------------------------------------------------------------
    @property
    def setup_needed(self) -> bool:
        return not self.users and not self.damaged

    def _find(self, name: str) -> str | None:
        return next((n for n in self.users if n.lower() == name.strip().lower()), None)

    def may(self, name: str, kind: str, item: str) -> bool:
        """kind: "see" or "control". Accounts from before the permissions existed keep full rights until edited."""
        if name == developer.NAME:
            return True  # only a developer session has this name: nobody else can be given it
        user = self.users.get(name)
        return user is not None and (user["admin"] or item in user.get(kind, SEE if kind == "see" else CONTROL))

    def rights(self, name: str, kind: str) -> list[str]:
        return [item for item in (SEE if kind == "see" else CONTROL) if self.may(name, kind, item)]

    def authorized_by(self, name: str) -> str:
        """The admin who last saved this account."""
        return self.users.get(self._find(name) or "", {}).get("by", "")

    def set_user(self, name: str, pin: str | None, admin: bool, see=SEE, control=tuple(CONTROL), by: str = "") -> None:
        """Add a user or change one. No PIN = keep the present one. A new PIN ends their open logins."""
        name = name.strip()
        if not NAME_RULE.fullmatch(name) or name.lower() == NOBODY.lower() or developer.is_developer_name(name):
            raise LoginRefused("Username: 2 to 20 letters, numbers, spaces, dots or dashes")
        if not set(see) <= set(SEE) or not set(control) <= set(CONTROL):
            raise LoginRefused("Unknown permission")
        see = set(see) | {CONTROL[item] for item in control}  # whoever switches something must see it
        if pin and not PIN_RULE.fullmatch(pin):
            raise LoginRefused("The PIN must be exactly 6 numbers")
        if pin and too_easy(pin):
            raise LoginRefused("That PIN is too easy to guess")
        with self._lock:
            if self.damaged:
                raise LoginRefused("The login file is damaged")
            name = self._find(name) or name
            users = dict(self.users)
            if pin:
                salt = secrets.token_bytes(16)
                secret = {"salt": base64.b64encode(salt).decode(), "hash": base64.b64encode(hash_pin(pin, salt)).decode()}
            elif name in users:
                secret = {k: users[name][k] for k in ("salt", "hash")}
            else:
                raise LoginRefused("A new user needs a PIN")
            users[name] = {"admin": admin, **secret, "by": by or users.get(name, {}).get("by", ""), "see": [i for i in SEE if i in see], "control": [i for i in CONTROL if i in control]}
            self._change(users, name)

    def remove_user(self, name: str) -> None:
        with self._lock:
            name = self._find(name) or ""
            if not name:
                raise LoginRefused("This user no longer exists")
            self._change({n: u for n, u in self.users.items() if n != name}, name)

    def _change(self, users: dict, name: str) -> None:
        if not any(u["admin"] for u in users.values()):
            raise LoginRefused("There must be at least one admin")
        if len(users) > MAX_USERS:
            raise LoginRefused(f"No more than {MAX_USERS} users")
        new_pin = users.get(name, {}).get("hash") != self.users.get(name, {}).get("hash")
        self._save(users)
        if new_pin:  # or removed
            self._sessions = {t: s for t, s in self._sessions.items() if s.name != name}
            self._failures.pop(name.lower(), None)

    def setup(self, name: str, pin: str) -> None:
        with self._lock:
            if not self.setup_needed:
                raise NotAllowed("The first admin already exists")
            self.set_user(name, pin, admin=True, by=name.strip())

    # ---- log in and out ------------------------------------------------------------------------
    def verify(self, name: str, pin: str) -> str:
        """The user's exact name. One check at a time, so parallel guesses do not get extra tries."""
        with self._lock:
            found = self._find(name)
            counter = found.lower() if found else "?"  # all unknown names share one counter
            wrong, last = self._failures.get(counter, (0, 0.0))
            wait = last + LOCKED_S - self._clock()
            if wrong >= MAX_FAILURES and wait > 0:
                raise LoginRefused(f"Too many wrong PINs. Try again in {int(wait // 60) + 1} min")
            user = self.users.get(found) if found else None
            salt = base64.b64decode(user["salt"]) if user else b"-" * 16
            right = hmac.compare_digest(hash_pin(pin, salt), base64.b64decode(user["hash"]) if user else b"")
            if not right:
                self._failures[counter] = (wrong + 1, self._clock())
                raise LoginRefused("Wrong username or PIN")
            self._failures.pop(counter, None)
            return found

    def verify_developer(self, password: str) -> None:
        """Same guessing limit as the users: 5 wrong passwords, then 5 minutes wait."""
        with self._lock:
            counter = developer.NAME.lower()
            wrong, last = self._failures.get(counter, (0, 0.0))
            wait = last + LOCKED_S - self._clock()
            if wrong >= MAX_FAILURES and wait > 0:
                raise LoginRefused(f"Too many wrong passwords. Try again in {int(wait // 60) + 1} min")
            if not developer.check(password):
                self._failures[counter] = (wrong + 1, self._clock())
                raise LoginRefused("Wrong username or PIN")
            self._failures.pop(counter, None)

    def login(self, name: str, pin: str) -> str:
        """Returns the session token. The developer name asks for the developer password instead of a PIN."""
        with self._lock:
            dev = developer.is_developer_name(name)
            if dev:
                self.verify_developer(pin)
                name = developer.NAME
            else:
                name = self.verify(name, pin)
            token = secrets.token_urlsafe(32)
            self._sessions[token] = Session(name, self._clock(), dev)
            while len(self._sessions) > 50:
                self._sessions.pop(next(iter(self._sessions)))
            return token

    def logout(self, token: str) -> None:
        with self._lock:
            self._sessions.pop(token, None)

    def _active(self, session: Session | None) -> bool:
        return session is not None and (self.timeout_s == 0 or self._clock() - session.used_at < self.timeout_s)

    def look(self, token: str) -> tuple[str | None, bool]:
        """(user, still logged in). Looking does not extend the login."""
        with self._lock:
            session = self._sessions.get(token)
            return (session.name if session else None), self._active(session)

    def touch(self, token: str) -> None:
        """The operator used the screen. A login that has timed out stays timed out."""
        with self._lock:
            session = self._sessions.get(token)
            if self._active(session):
                session.used_at = self._clock()

    # ---- the check -----------------------------------------------------------------------------
    def operator(self, token: str, quick: bool = False, item: str | None = None) -> Operator:
        """Who may do this now. `quick`: it answers an alarm, so nobody has to log in for it."""
        with self._lock:
            session = self._sessions.get(token)
            allowed = session is not None and not self.damaged and (item is None or self.may(session.name, "control", item))
            if allowed and self._active(session):
                session.used_at = self._clock()
                return Operator(session.name)
            if quick:
                return Operator(session.name if session else NOBODY, alarm=True)
            if self.damaged:
                raise NotAllowed("The login file is damaged. Control is locked.")
            if session and not allowed:
                raise NotAllowed("Your account may not do this")
            raise LoginRequired("Log in to control the building")

    def admin(self, token: str) -> Operator:
        with self._lock:
            who = self.operator(token)
            if who.name != developer.NAME and not self.users[who.name]["admin"]:
                raise NotAllowed("Only an admin can do this")
            return who

    def is_developer(self, token: str) -> bool:
        session = self._sessions.get(token)
        return bool(session and session.dev and self._active(session))

    def developer(self, token: str) -> Operator:
        """The high-level tools. Works also when the login file is damaged, so the developer can repair it."""
        with self._lock:
            session = self._sessions.get(token)
            if session is None or not self._active(session):
                raise LoginRequired("Log in as the developer")
            if not session.dev:
                raise NotAllowed("Only the developer can do this")
            session.used_at = self._clock()
            return Operator(session.name)

    def reset_now(self) -> None:
        """Delete every user and login from the running server (the developer tool). The developer stays logged in."""
        with self._lock:
            self.reset()
            self.users, self.damaged, self.version = {}, False, 0
            self._sessions = {t: s for t, s in self._sessions.items() if s.dev}
            self._failures.clear()
