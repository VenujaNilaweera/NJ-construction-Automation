"""Settings screen: data source, AWS connection and low-level alarm minimums."""
from __future__ import annotations

import asyncio
import re
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request

from app.api.deps import Admin, Developer, Logins, Plant, Store, Token, note
from app.api.schemas import AlarmLimitsBody, LockTimeBody, ConnectionTest, SettingsIn, SettingsOut
from app.services.plant import create_reader, create_source
from app.services.settings_store import AlarmLimits, AppSettings, AwsKeys, SettingsStore
from app.sources.aws_shadow import AwsShadowSource
from app.sources.aws_sign_in import AccessRefused
from app.sources.base import SourceError

router = APIRouter(prefix="/api/settings", tags=["settings"])


def build_settings(store: SettingsStore) -> SettingsOut:
    saved, keys = store.load(), store.load_keys()
    return SettingsOut(source=saved.source, thingName=saved.thing_name, signIn=saved.sign_in, endpoint=saved.endpoint,
                       certificateFolder=saved.certificate_folder, region=saved.region,
                       savedKeyId=keys.masked_id if keys else None)


def check(ok: object, message: str) -> None:
    """400 with a message for the operator when a form field is wrong."""
    if not ok:
        raise HTTPException(400, message)


def read_form(form: SettingsIn, store: SettingsStore) -> tuple[AppSettings, AwsKeys | None]:
    """Check the form. Empty key fields mean "keep the saved keys"."""
    saved = store.load()
    settings = AppSettings(
        source=form.source,
        thing_name=form.thingName.strip(),
        sign_in=form.signIn,
        endpoint=form.endpoint.strip().removeprefix("https://").rstrip("/."),
        certificate_folder=form.certificateFolder.strip().strip('"'),
        region=form.region.strip() or saved.region,
    )
    keys = store.load_keys()
    if form.source != "aws":
        return settings, keys

    check(re.fullmatch(r"[A-Za-z0-9:_-]{1,128}", settings.thing_name), "Thing name is empty or has characters AWS does not allow")
    if form.signIn == "certificate":
        check(re.fullmatch(r"[a-z0-9]+-ats\.iot\.[a-z0-9-]+\.amazonaws\.com", settings.endpoint),
              "The AWS IoT address must look like xxxx-ats.iot.ap-southeast-2.amazonaws.com")
        check(settings.certificate_folder and Path(settings.certificate_folder).is_dir(), "Certificate folder not found")
        return settings, keys

    check(re.fullmatch(r"[a-z]{2}(-[a-z]+)+-\d", settings.region), "Region must look like ap-southeast-2")
    key_id, secret = form.accessKeyId.strip(), form.secretAccessKey.get_secret_value().strip()
    check(bool(key_id) == bool(secret), "Enter both the access key ID and the secret access key")
    if key_id:
        check(re.fullmatch(r"AKIA[A-Z0-9]{12,124}", key_id), "The access key ID must start with AKIA, without spaces")
        keys = AwsKeys(key_id, secret)
    check(keys, "Enter the access key ID and the secret access key")
    return settings, keys


def test_aws(settings: AppSettings, keys: AwsKeys | None) -> ConnectionTest:
    reader = None
    try:
        reader = create_reader(settings, keys)
        age = round(AwsShadowSource(reader).read().age_s)
    except AccessRefused as exc:
        return ConnectionTest(ok=False, message=reader.explain_refusal() or str(exc))
    except SourceError as exc:
        return ConnectionTest(ok=False, message=str(exc))
    finally:
        if reader:
            reader.close()
    if age > AwsShadowSource.stale_after_s:
        return ConnectionTest(ok=False, message=f"Connected to AWS, but the PLC last sent data {age} seconds ago")
    return ConnectionTest(ok=True, message=f"Connected. The PLC sent data {age} seconds ago")


@router.get("")
def get_settings(store: Store) -> SettingsOut:
    return build_settings(store)


@router.post("/test", dependencies=[Developer])
def test_connection(form: SettingsIn, store: Store) -> ConnectionTest:
    """Try the entered (or saved) AWS connection without saving anything."""
    settings, keys = read_form(form.model_copy(update={"source": "aws"}), store)
    return test_aws(settings, keys)


@router.put("", dependencies=[Developer])
async def save_settings(form: SettingsIn, store: Store, plant: Plant, request: Request, logins: Logins, token: Token) -> SettingsOut:
    """Save and switch to the chosen source at once."""
    settings, keys = await asyncio.to_thread(read_form, form, store)
    if keys and keys != await asyncio.to_thread(store.load_keys):
        await asyncio.to_thread(store.save_keys, keys)
    store.save(settings)
    note(logins, token, "settings", f"Saved the connection: {settings.source}")
    await plant.switch(await asyncio.to_thread(create_source, settings, keys, request.app.state.config))
    return build_settings(store)


@router.delete("/keys", dependencies=[Developer])
async def delete_keys(store: Store, plant: Plant, request: Request) -> SettingsOut:
    """Remove the AWS keys from this PC."""
    await asyncio.to_thread(store.delete_keys)
    settings = store.load()
    if settings.source == "aws" and settings.sign_in == "access_key":
        await plant.switch(create_source(settings, None, request.app.state.config))
    return build_settings(store)


@router.get("/limits")
def get_limits(store: Store) -> AlarmLimitsBody:
    limits = store.load_limits()
    return AlarmLimitsBody(tankMinM=limits.tank_min_m, sumpMinPct=limits.sump_min_pct)


@router.put("/limits", dependencies=[Admin])
def save_limits(body: AlarmLimitsBody, store: Store, plant: Plant, logins: Logins, token: Token) -> AlarmLimitsBody:
    limits = AlarmLimits(tank_min_m=body.tankMinM, sump_min_pct=body.sumpMinPct)
    store.save_limits(limits)
    plant.set_limits(limits)
    note(logins, token, "settings", f"Alarm levels: tank {body.tankMinM} m, sump {body.sumpMinPct} %")
    return body


@router.get("/lock")
def get_lock(logins: Logins) -> LockTimeBody:
    """Minutes without use before a login locks (0 = never)."""
    return LockTimeBody(minutes=logins.lock_minutes)


@router.put("/lock", dependencies=[Admin])
def save_lock(body: LockTimeBody, logins: Logins, token: Token) -> LockTimeBody:
    logins.set_lock_minutes(body.minutes)
    note(logins, token, "settings", "Logins never lock" if body.minutes == 0 else f"Logins lock after {body.minutes} min without use")
    return body
