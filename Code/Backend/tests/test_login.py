"""Ways around the login. Every one of these must fail."""
import json
import re

import pytest

from app.domain.alarms import quick_action
from app.services import accounts as rules
from app.services.accounts import Accounts, LoginRefused, LoginRequired, NotAllowed
from app.services.login_share import seal, unseal
from app.sources.base import Command
from tests.conftest import MemoryVault

PIN = "482915"


class Clock:
    now = 0.0

    def __call__(self):
        return self.now


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def people(tmp_path, clock):
    a = Accounts(tmp_path, MemoryVault(), clock)
    a.setup("Venuja", PIN)
    a.set_user("Guard", "739164", admin=False)
    return a


CONTROL = [("put", "/api/water/schedule/pump/auto", {"auto": False}), ("post", "/api/water/schedule/valve/timers", {"start": "06:00", "end": "07:00", "days": [0]}),
           ("post", "/api/water/pump", {"on": False}), ("post", "/api/water/valve", {"open": True}), ("post", "/api/lights/indoor", {"on": True})]
ADMIN = [("put", "/api/settings/limits", {"tankMinM": 1, "sumpMinPct": 90}), ("put", "/api/settings/lock", {"minutes": 0}), ("delete", "/api/settings/keys", None),
         ("post", "/api/login/users", {"name": "Me", "pin": PIN, "admin": True}), ("delete", "/api/login/users/Admin", None),
         ("get", "/api/login/users", None), ("post", "/api/login/phone-file", None), ("post", "/api/system/simulation/pump-trip?tripped=true", None),
         ("put", "/api/settings", {}), ("post", "/api/settings/test", {})]


@pytest.mark.parametrize("token", [None, "", "made-up"])
def test_without_a_login_everything_can_be_seen_but_nothing_changed(stranger, token):
    headers = {} if token is None else {"X-Session": token}
    for method, path, body in CONTROL + ADMIN:
        reply = stranger.request(method, path, json=body, headers=headers)
        assert reply.status_code == 401, (path, reply.status_code)
    for method, path in (("post", "/api/maintenance"), ("put", "/api/maintenance/1"), ("delete", "/api/maintenance/1"), ("post", "/api/maintenance/1/done")):
        job = {"date": "2026-12-10", "equipment": "gen", "task": "x", "start": "09:00"}
        assert stranger.request(method, path, json=job, headers=headers).status_code == 401, path
    for path in ("/api/water/state", "/api/alarms", "/api/energy/meters", "/api/lights", "/api/system/status", "/api/system/last-commands"):
        assert stranger.get(path, headers=headers).status_code == 200


def test_every_changing_path_is_known(stranger):
    """A new POST / PUT / DELETE path must be added here on purpose."""
    open_paths = {"/api/login", "/api/login/setup", "/api/login/logout", "/api/login/touch", "/api/login/pin",
                  "/api/system/shutdown",   # asks name and PIN itself
                  "/api/system/app-closed"}  # asks the key only the app that started the server has
    checked = {"/api/water/pump", "/api/water/valve", "/api/water/schedule/{device}/auto", "/api/water/schedule/{device}/skip", "/api/water/schedule/{device}/timers", "/api/water/schedule/{device}/timers/{timer_id}", "/api/lights/{light_id}", "/api/settings", "/api/settings/test", "/api/settings/keys",
               "/api/settings/limits", "/api/settings/lock", "/api/login/users", "/api/login/users/{name}", "/api/login/phone-file",
               "/api/developer/reset-connection", "/api/developer/reset-water", "/api/developer/test-send", "/api/developer/reset-logins", "/api/developer/restart", "/api/maintenance", "/api/maintenance/{job_id}", "/api/maintenance/{job_id}/done", "/api/system/simulation/pump-trip"}
    changing = {path for path, methods in stranger.get("/openapi.json").json()["paths"].items() if set(methods) - {"get"}}
    assert changing == open_paths | checked


def test_second_setup_and_operator_rights(client):
    assert client.post("/api/login/setup", json={"name": "Thief", "pin": PIN}).status_code == 403
    client.post("/api/login/users", json={"name": "Guard", "pin": "739164", "control": ["pump"]})
    guard = {"X-Session": client.post("/api/login", json={"name": "guard", "pin": "739164"}).json()["token"]}
    assert client.post("/api/water/pump", json={"on": True}, headers=guard).status_code == 200
    assert client.get("/api/system/last-commands").json()["pump"]["user"] == "Guard"
    for method, path, body in ADMIN:
        if body != {}:
            assert client.request(method, path, json=body, headers=guard).status_code == 403, path


def test_timeout_and_alarm(people, clock):
    token = people.login("Venuja", PIN)
    clock.now += rules.TIMEOUT_S - 1
    people.touch(token)
    clock.now += rules.TIMEOUT_S - 1
    assert not people.operator(token).alarm
    clock.now += rules.TIMEOUT_S
    people.touch(token)                                   # cannot wake a timed-out login
    people.look(token)
    with pytest.raises(LoginRequired):
        people.operator(token)
    assert people.operator(token, quick=True).alarm       # alarm: allowed, and marked
    with pytest.raises(LoginRequired):
        people.operator(token)                            # it did not log the user in again
    with pytest.raises(LoginRequired):
        people.admin(token)
    people.logout(token)
    with pytest.raises(LoginRequired):
        people.operator(token)
    assert people.operator("", quick=True) == rules.Operator("No login", alarm=True)   # alarm: no login needed
    with pytest.raises(LoginRefused):
        people.set_user("no login", PIN, admin=False)


def test_alarm_without_login_through_the_api(stranger):
    plant = stranger.app.state.plant
    plant.source.set_pump_trip(True)
    plant.state.snapshot = __import__("dataclasses").replace(plant.state.snapshot, pump_trip=True)
    assert stranger.post("/api/water/pump", json={"on": True}).status_code == 401      # someone may be at the motor
    assert stranger.post("/api/lights/indoor", json={"on": False}).status_code == 401
    assert stranger.post("/api/water/pump", json={"on": False}).status_code == 200
    last = stranger.get("/api/system/last-commands").json()["pump"]
    assert last["user"] == "No login" and last["alarm"]


def test_alarm_opens_only_the_answer_to_it():
    def allowed(**on):
        return {(c.value, v) for c in Command for v in (True, False) if quick_action(c, v, **{"trip": False, "sump_low": False, "tank_low": False, **on})}
    stop = {("pump", False), ("valve", False)}
    assert allowed() == set()
    assert allowed(trip=True) == allowed(sump_low=True) == allowed(trip=True, tank_low=True) == stop
    assert allowed(tank_low=True) == stop | {("pump", True)}


def test_guessing_is_stopped(people, clock):
    for _ in range(rules.MAX_FAILURES):
        with pytest.raises(LoginRefused):
            people.login("Venuja", "000001")
    with pytest.raises(LoginRefused, match="Too many"):
        people.login("VENUJA ", PIN)                      # even the right PIN waits
    people.login("Guard", "739164")                       # others are not locked out
    clock.now += rules.LOCKED_S
    people.login("Venuja", PIN)


def test_removed_user_and_new_pin_end_the_login(people):
    guard, admin = people.login("Guard", "739164"), people.login("Venuja", PIN)
    people.remove_user("Guard")
    people.set_user("Venuja", "918273", admin=True)
    for token in (guard, admin):
        with pytest.raises(LoginRequired):
            people.operator(token)
    with pytest.raises(LoginRefused):
        people.remove_user("Venuja")                      # the last admin


@pytest.mark.parametrize("pin", ["1234", "48291", "4829157", "123456", "000000", "654321", "abcdef", "٤٨٢٩١٥"])
def test_weak_pins(people, pin):
    with pytest.raises(LoginRefused):
        people.set_user("New", pin, admin=False)


def test_changed_or_deleted_file_locks_control(tmp_path):
    vault = MemoryVault()
    Accounts(tmp_path, vault).setup("Venuja", PIN)
    file = tmp_path / "users.json"
    assert PIN not in file.read_text()
    good = json.loads(file.read_text())
    good["body"]["users"]["Thief"] = good["body"]["users"]["Venuja"]
    file.write_text(json.dumps(good))
    edited = Accounts(tmp_path, vault)
    file.unlink()
    for a in (edited, Accounts(tmp_path, vault)):
        assert a.damaged and not a.setup_needed
        with pytest.raises(NotAllowed):
            a.operator("")
        with pytest.raises(NotAllowed):
            a.setup("Thief", PIN)


def test_shared_list_is_unreadable_and_cannot_be_changed():
    key = b"k" * 32
    text = seal(key, {"users": ["Venuja"]})
    assert unseal(key, text) == {"users": ["Venuja"]}
    assert unseal(b"x" * 32, text) is None and unseal(key, ("B" if text[0] == "A" else "A") + text[1:]) is None
    assert unseal(key, None) is None and unseal(key, "rubbish") is None


def test_logins_reach_the_shadow_once_also_with_the_plc_off(people, tmp_path):
    from types import SimpleNamespace as Box

    from cryptography.hazmat.primitives import serialization as s
    from cryptography.hazmat.primitives.asymmetric import rsa

    from app.services.login_share import LoginShare, document, make_phone_file, open_stamped, share_key, stamped
    pem = rsa.generate_private_key(65537, 2048).private_bytes(s.Encoding.PEM, s.PrivateFormat.TraditionalOpenSSL, s.NoEncryption())
    (tmp_path / "x-private.pem.key").write_bytes(pem)
    sent = []
    snapshot = Box(logins=None)
    plant = Box(state=Box(source="aws", online=False, snapshot=snapshot, read_error=None), source=Box(report=sent.append))
    share = LoginShare(plant, people, Box(load=lambda: Box(sign_in="certificate", certificate_folder=str(tmp_path))))
    share.check()
    share.check()
    assert len(sent) == 1 and open_stamped(people, unseal(share_key(pem), sent[0]["logins"])) == document(people)
    snapshot.logins = sent[0]["logins"]
    people.remove_user("Guard")
    share.check()                                         # a removed user is sent at once
    assert len(open_stamped(people, unseal(share_key(pem), sent[1]["logins"]))["users"]) == 1
    # someone with the connection file puts a fake list in the shadow: no stamp, so the server replaces it
    other = Accounts(tmp_path / "other", MemoryVault())
    other.setup("Thief", PIN)
    for fake in (document(people), stamped(other), {**stamped(people), "list": json.dumps(document(other))}):
        assert open_stamped(people, fake) is None
        snapshot.logins, share.sent_at = seal(share_key(pem), fake), float("-inf")
        share.check()
    assert len(sent) == 5
    (tmp_path / "x-certificate.pem.crt").write_text("cert")
    made = json.loads(make_phone_file(people, Box(certificate_folder=str(tmp_path), endpoint="e", thing_name="t")).read_text())
    assert set(made) == {"endpoint", "thing", "certificate", "privateKey", "serverKey"}


def test_each_person_gets_only_what_is_ticked(client):
    def save(**rights):
        assert client.post("/api/login/users", json={"name": "Guard", **rights}).status_code == 200
    def code(method, path, body=None):
        return client.request(method, path, json=body, headers=guard).status_code
    save(pin="739164", see=["energy"], control=["valve"])
    guard = {"X-Session": client.post("/api/login", json={"name": "Guard", "pin": "739164"}).json()["token"]}
    assert code("post", "/api/water/valve", {"open": True}) == 200
    assert code("post", "/api/water/pump", {"on": True}) == code("post", "/api/lights/indoor", {"on": True}) == 403
    assert code("post", "/api/maintenance/1/done") == 403
    me = client.get("/api/login", headers=guard).json()
    assert (me["see"], me["control"]) == (["energy", "water"], ["valve"])              # valve -> water
    save(see=["history"])                                  # no PIN: rights change at once, the login stays
    assert code("post", "/api/water/valve", {"open": False}) == 403
    assert client.post("/api/login/users", json={"name": "New", "see": ["energy"]}).status_code == 400                # no PIN
    assert client.post("/api/login/users", json={"name": "New", "pin": PIN, "control": ["all"]}).status_code == 400


def test_alarm_action_is_open_to_everyone_and_rights_are_kept(people, clock):
    people.set_user("Guard", "739164", False, see=["energy"], control=["lights"])
    token = people.login("Guard", "739164")
    clock.now += rules.TIMEOUT_S
    with pytest.raises(NotAllowed):
        people.operator(token, item="pump")
    assert people.operator(token, quick=True, item="pump").alarm
    people.set_user("Guard", "518263", False, people.rights("Guard", "see"), people.rights("Guard", "control"))
    assert (people.rights("Guard", "see"), people.rights("Guard", "control")) == (["energy", "lights"], ["lights"])


def test_only_an_admin_pin_shuts_the_server_down(client):
    stops = []
    client.app.state.stop = lambda: stops.append(1)
    client.post("/api/login/users", json={"name": "Guard", "pin": "739164"})

    def ask(**body):
        return client.post("/api/system/shutdown", json=body).status_code
    assert ask() == 400                                            # being logged in is not enough
    assert ask(name="Admin", pin="000001") == 400
    assert ask(name="Guard", pin="739164") == 403
    assert not stops
    assert ask(name="Admin", pin="482915") == 200 and stops == [1]


def test_activity_log_says_who_did_it_and_who_allowed_it(client, monkeypatch):
    from app.db import audit
    lines = []
    monkeypatch.setattr(audit, "add", lambda kind, action, who, allowed="", device="", at=None: lines.append((kind, action, who, allowed)))
    client.post("/api/login/users", json={"name": "Guard", "pin": "739164", "control": ["lights"]})
    client.post("/api/login/users", json={"name": "Guard", "control": []})
    client.post("/api/login", json={"name": "Guard", "pin": "000001"})
    client.put("/api/settings/limits", json={"tankMinM": 0.4, "sumpMinPct": 25})
    client.delete("/api/login/users/Guard")
    assert [x[0] for x in lines] == ["user", "user", "login", "settings", "user"]
    assert lines[0] == ("user", "Added user Guard: sees lights; controls lights", "Admin", "Admin")
    assert lines[1][1].startswith("Changed user Guard") and lines[2][2] == "Guard"
    assert not any("739164" in x[1] or "000001" in x[1] for x in lines)       # never a PIN
    assert client.app.state.logins.authorized_by("admin") == "Admin"
    assert client.get("/api/login/activity").json() == {"ready": False, "items": []}   # tests never touch the database


def test_admin_sets_how_long_a_login_lasts(tmp_path, clock):
    a = Accounts(tmp_path, MemoryVault(), clock)
    a.setup("Venuja", PIN)
    token = a.login("Venuja", PIN)
    a.set_lock_minutes(60)
    clock.now += 59 * 60
    assert a.look(token)[1]
    clock.now += 2 * 60
    assert not a.look(token)[1]
    token = a.login("Venuja", PIN)
    a.set_lock_minutes(0)  # never: stays until logout
    clock.now += 30 * 24 * 3600
    assert a.look(token)[1]
    assert Accounts(tmp_path, MemoryVault(), clock).lock_minutes == 0  # kept in a file
    with pytest.raises(ValueError):
        a.set_lock_minutes(24 * 60 + 1)


DEV_PW = "test-developer-password"


@pytest.fixture
def dev(monkeypatch):
    from app.services import developer
    monkeypatch.setattr(developer, "check", lambda password: password == DEV_PW)
    return developer


def test_developer_has_his_own_login_and_everything_else_stays_closed(client, dev):
    """The admin of the building cannot do what the developer can."""
    assert client.put("/api/settings", json={"source": "aws"}).status_code == 403
    assert client.get("/api/developer/info").status_code == 403
    assert client.post("/api/login/users", json={"name": "VenusDV", "pin": "482916", "admin": True}).status_code == 400  # reserved
    client.headers["X-Session"] = client.post("/api/login", json={"name": " venusdv ", "pin": DEV_PW}).json()["token"]
    me = client.get("/api/login").json()
    assert me["developer"] and me["admin"] and me["user"] == "VenusDV"
    assert client.get("/api/developer/info").status_code == 200
    assert "VenusDV" not in [u["name"] for u in client.get("/api/login/users").json()]


def test_developer_password_is_guarded_like_a_pin(stranger, dev):
    for _ in range(rules.MAX_FAILURES):
        assert stranger.post("/api/login", json={"name": "VenusDV", "pin": "wrong password"}).status_code == 400
    refused = stranger.post("/api/login", json={"name": "VenusDV", "pin": DEV_PW})
    assert refused.status_code == 400 and "Too many" in refused.json()["detail"]


def test_developer_can_reset_the_logins_and_nobody_else_can(client, dev):
    assert client.post("/api/developer/reset-logins").status_code == 403
    token = client.post("/api/login", json={"name": "VenusDV", "pin": DEV_PW}).json()["token"]
    assert client.post("/api/developer/reset-logins", headers={"X-Session": token}).status_code == 200
    status = client.get("/api/login", headers={"X-Session": token}).json()
    assert status["setupNeeded"] and status["developer"]


def test_the_password_is_not_in_the_code():
    import pathlib
    text = (pathlib.Path(rules.__file__).parent / "developer.py").read_text(encoding="utf-8")
    from app.services import developer
    assert "HASH = bytes.fromhex" in text
    literals = re.findall(r'"([^"\n]+)"', text)
    assert not any(developer.check(s) for s in literals)


def test_only_the_developer_resets_the_water_history(client, dev, monkeypatch):
    from app.db import queries
    monkeypatch.setattr(queries, "reset_water_history", lambda: 3)
    assert client.post("/api/developer/reset-water").status_code == 403   # an admin cannot
    token = client.post("/api/login", json={"name": "VenusDV", "pin": DEV_PW}).json()["token"]
    assert client.post("/api/developer/reset-water", headers={"X-Session": token}).json() == {"days": 3}


def test_low_level_minimums_are_shared_with_the_phones(tmp_path):
    from types import SimpleNamespace as Box
    from app.services.login_share import LoginShare
    from app.services.settings_store import AlarmLimits
    sent = []
    plant = Box(state=Box(source="aws", snapshot=Box(), read_error=None), limits=AlarmLimits(0.4, 25.0), source=Box(report=sent.append))
    share = LoginShare(plant, Accounts(tmp_path, MemoryVault()), Box(data_dir=tmp_path))
    share.share_limits()
    share.share_limits()   # nothing changed: not sent again
    assert sent == [{"lim": [0.4, 25.0]}]
    plant.limits = AlarmLimits(0.5, 25.0)
    share.share_limits()
    assert sent[-1] == {"lim": [0.5, 25.0]}
