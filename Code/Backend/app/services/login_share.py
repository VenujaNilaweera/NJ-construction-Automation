"""
Shares the logins with the phones through the AWS shadow (reported.logins).

The list holds names, PIN hashes and what each person may see and control, and it is encrypted (AES-GCM). The key comes from the private key that this
PC and the phones already have, so in the AWS console it is unreadable.

The list also carries a stamp (ECDSA signature) that only this server can make. The phones have the public half,
from the connection file made here, and refuse a list without the right stamp. So every list comes from an admin.
The PLC never sees it: it only receives "desired" values.
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import logging
import secrets
import time
from datetime import datetime
from pathlib import Path

from cryptography.exceptions import InvalidSignature, InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.serialization import load_pem_private_key

from app.db import audit
from app.services import server_log
from app.services.accounts import ITERATIONS, Accounts

log = logging.getLogger("nj.logins")
CHECK_EVERY_S, SEND_AGAIN_S = 5, 60


def share_key(private_key_pem: bytes) -> bytes:
    """Login.java makes the same key."""
    d = load_pem_private_key(private_key_pem, None).private_numbers().d
    return hmac.new(b"nj-bms logins v1", f"{d:x}".encode(), hashlib.sha256).digest()


def seal(key: bytes, document: dict) -> str:
    nonce = secrets.token_bytes(12)
    return base64.b64encode(nonce + AESGCM(key).encrypt(nonce, json.dumps(document).encode(), None)).decode()


def unseal(key: bytes, text: str | None) -> dict | None:
    try:
        data = base64.b64decode(text or "")
        return json.loads(AESGCM(key).decrypt(data[:12], data[12:], None))
    except (ValueError, InvalidTag):
        return None


def stamped(accounts: Accounts) -> dict:
    text = json.dumps(document(accounts))
    signature = accounts.stamp_key().sign(text.encode(), ec.ECDSA(hashes.SHA256()))
    return {"list": text, "stamp": base64.b64encode(signature).decode()}


def open_stamped(accounts: Accounts, envelope: dict | None) -> dict | None:
    """The list, or None when the stamp is not ours."""
    try:
        accounts.stamp_key().public_key().verify(base64.b64decode(envelope["stamp"]), envelope["list"].encode(), ec.ECDSA(hashes.SHA256()))
        return json.loads(envelope["list"])
    except (TypeError, KeyError, ValueError, AttributeError, InvalidSignature):
        return None


def private_key_file(folder: str) -> Path:
    return next(Path(folder).glob("*-private.pem.key"))


def make_phone_file(accounts: Accounts, settings) -> Path:
    """The connection file for the phones. It can control the building: it stays in the certificate folder."""
    folder = Path(settings.certificate_folder)
    public = accounts.stamp_key().public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    target = folder / "nj-phone.njkey"
    target.write_text(json.dumps({
        "endpoint": settings.endpoint, "thing": settings.thing_name,
        "certificate": next(folder.glob("*-certificate.pem.crt")).read_text(), "privateKey": private_key_file(folder).read_text(),
        "serverKey": base64.b64encode(public).decode()}), encoding="utf-8")
    return target


def document(accounts: Accounts) -> dict:
    return {"server": accounts.server, "version": accounts.version, "iterations": ITERATIONS,
            "users": [{"n": n, "s": u["salt"], "h": u["hash"],
                       "v": accounts.rights(n, "see"), "c": accounts.rights(n, "control")} for n, u in accounts.users.items()]}


class LoginShare:
    def __init__(self, plant, accounts: Accounts, store) -> None:
        self.plant, self.accounts, self.store = plant, accounts, store
        self.sent_at = float("-inf")
        self.sent_version = 0
        self.sent_limits: list[float] = []
        self.limits_at = float("-inf")
        self.phone_off = None  # id of the last phone shut-down saved

    def note_phone_off(self) -> None:
        """Save in the activity log that someone shut down the app on a phone. Works with the PLC off too."""
        off = self.plant.state.snapshot.phone_off if self.plant.state.snapshot else None
        if off is None or off.id == self.phone_off or not audit.ready():
            return
        at, action = datetime.fromtimestamp(int(off.at)), "Phone app shut down, no alarms on that phone"
        if not audit.command_saved(at, action, "phone"):
            audit.add("phone", action, off.user, device=off.device, at=at)
        self.phone_off = off.id

    def share_limits(self) -> None:
        """The low-level minimums from Settings go to the shadow (reported.lim), so the phones raise the same alarms."""
        state = self.plant.state
        if state.source != "aws" or not state.snapshot or state.read_error:
            return
        limits = [self.plant.limits.tank_min_m, self.plant.limits.sump_min_pct]
        if limits == self.sent_limits and time.monotonic() - self.limits_at < SEND_AGAIN_S:
            return
        self.plant.source.report({"lim": limits})
        self.sent_limits, self.limits_at = limits, time.monotonic()
        log.info("Sent the low-level minimums to the phones: tank %s m, sump %s %%", *limits)

    async def run(self) -> None:
        while True:
            server_log.still_alive(self.store.data_dir)
            try:
                await asyncio.to_thread(self.note_phone_off)
                await asyncio.to_thread(self.check)
                await asyncio.to_thread(self.share_limits)
            except Exception as exc:
                log.warning("Could not share the logins: %s", exc)
            await asyncio.sleep(CHECK_EVERY_S)

    def check(self) -> None:
        """Send the list when the shadow does not have it. Removing a user reaches the phones the same way."""
        state, settings = self.plant.state, self.store.load()
        if (not self.accounts.users or state.source != "aws" or not state.snapshot or state.read_error
                or settings.sign_in != "certificate"):  # the PLC may be off, AWS must answer
            return
        if self.sent_version == self.accounts.version and time.monotonic() - self.sent_at < SEND_AGAIN_S:
            return
        key = share_key(private_key_file(settings.certificate_folder).read_bytes())
        if open_stamped(self.accounts, unseal(key, state.snapshot.logins)) == document(self.accounts):
            return  # anything else in the shadow, also a fake list, is replaced
        self.plant.source.report({"logins": seal(key, stamped(self.accounts))})
        self.sent_at, self.sent_version = time.monotonic(), self.accounts.version
        log.info("Sent %d logins to the phones", len(self.accounts.users))
