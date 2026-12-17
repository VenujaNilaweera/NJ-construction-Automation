"""The AWS shadow source, with a message the real PLC published on 8 Dec 2026."""
import io
import json
import time

import pytest

from app.services import developer
from botocore.exceptions import ClientError, EndpointConnectionError

from app.services.live_state import LiveState
from app.services.settings_store import AppSettings, AwsKeys
from app.sources import aws_shadow, aws_sign_in
from app.sources.base import CommandBy, Command, SourceError

REPORTED = {"welcome": "aws-iot", "wc": 20, "tk": 393, "sp": 265,
            "m": [4220, 285, 500, 10, 3970, 8, 522, 8, 4215, 95, 500, 10, 4210, 140, 500, 9],
            "pr": 1, "vo": 0, "li": 0, "lo": 0, "a_pump": 0}


def shadow(age=3, **changes):
    return {"state": {"reported": REPORTED | changes},
            "metadata": {"reported": {"wc": {"timestamp": 1000}}}, "timestamp": 1000 + age}


class FakeAws:
    """Replaces the boto3 client. `reply` is a shadow, or an error to raise."""

    reply = shadow()

    def get_thing_shadow(self, thingName):
        if isinstance(self.reply, Exception):
            raise self.reply
        return {"payload": io.BytesIO(json.dumps(self.reply).encode())}

    def update_thing_shadow(self, thingName, payload):
        self.sent = json.loads(payload)

    def get_caller_identity(self):
        raise ClientError({"Error": {"Code": "SignatureDoesNotMatch"}}, "GetCallerIdentity")

    def close(self):
        pass


@pytest.fixture
def aws(monkeypatch):
    fake = FakeAws()
    monkeypatch.setattr(aws_sign_in.boto3.Session, "client", lambda *args, **kwargs: fake)
    return fake


@pytest.fixture
def client(stranger, monkeypatch):
    """Connection settings are for the developer login only."""
    monkeypatch.setattr(developer, "check", lambda password: password == "test-developer-password")
    stranger.headers["X-Session"] = stranger.post("/api/login", json={"name": developer.NAME, "pin": "test-developer-password"}).json()["token"]
    return stranger


@pytest.fixture
def aws_client(aws, store, client):
    form = {"source": "aws", "signIn": "access_key", "region": "ap-southeast-2", "thingName": "NJ-S7-1200",
            "accessKeyId": "AKIAIOSFODNN7EXAMPLE", "secretAccessKey": "not-a-real-secret"}
    assert client.put("/api/settings", json=form).status_code == 200
    return client


def test_real_message_is_decoded():
    s = aws_shadow.parse_shadow(shadow())
    assert s.registers[:4] == [4220, 285, 500, 10]
    assert s.on[Command.PUMP] and not s.on[Command.VALVE] and not s.pump_trip
    assert (s.water_total_l, s.tank_raw, s.sump_raw, s.age_s) == (20, 393, 265, 3)


@pytest.mark.parametrize("bad", [{"m": [1, 2]}, {"m": None}, {"pr": None, "wc": "x"}])
def test_incomplete_message_is_reported(bad):
    with pytest.raises(SourceError):
        aws_shadow.parse_shadow(shadow(**bad))


def test_shadow_values_reach_the_screens(aws_client):
    ceb = aws_client.get("/api/energy/meters").json()[0]
    assert (ceb["v"], ceb["a"], ceb["kw"]) == ("422.0", "28.5", "20.8")
    water = aws_client.get("/api/water/state").json()
    assert water["pump"]["commandOn"] is None and water["valve"]["commandOpen"] is None  # feedback is not a command
    assert all(light["readOnly"] for light in aws_client.get("/api/lights").json())
    assert water["pump"]["running"] and water["meter"]["todayL"] == "20.0"
    assert water["tank"] == {"levelM": 0.54, "capacityM": 1.2, "label": "Medium level"}  # 393 of 875
    assert water["sump"] == {"label": "Medium level", "ok": True, "fill": 0.3}
    status = aws_client.get("/api/system/status").json()
    assert status["cloudOnline"] and status["plcOnline"] and status["dataAgeS"] == 3


def test_commands_need_the_new_plc_program(aws_client):
    assert aws_client.post("/api/water/pump", json={"on": True}).status_code == 409


def test_light_turns_on_only_after_the_plc_reports_the_output(aws, aws_client):
    commands_off = {"pc": 0, "vc": 0, "ci": 0, "co": 0}
    aws.reply = shadow(**commands_off)
    time.sleep(0.1)
    aws_client.put("/api/settings", json={"source": "aws", "signIn": "access_key", "thingName": "NJ-S7-1200"})  # reads again

    light = aws_client.post("/api/lights/indoor", json={"on": True}).json()
    assert aws.sent["state"]["desired"] == {"pc": None, "vc": None, "ci": 1, "co": None}   # the PLC gets only this
    note = aws.sent["state"]["reported"]["by_ci"]
    assert (note["u"], note["v"], note["a"]) == ("VenusDV", 1, 0) and note["d"] and note["n"]
    assert light["on"] is False and light["commanded"] is True  # "Turning on..."

    aws.reply = shadow(**commands_off | {"ci": 1, "li": 1})     # the PLC switched the output
    time.sleep(1.5)
    light = aws_client.get("/api/lights").json()[0]
    assert light["on"] is True and "commanded" not in light


def test_command_the_plc_does_not_take_is_given_up(monkeypatch):
    monkeypatch.setattr(aws_shadow, "COMMAND_TIMEOUT_S", 0.05)
    reader = type("Reader", (), {"fetch": lambda _: json.dumps(shadow(pc=0, vc=0, ci=0, co=0)), "update": lambda *_: None})()
    source = aws_shadow.AwsShadowSource(reader)
    source.read()
    source.send(Command.VALVE, True, CommandBy("Venuja", "PC", True, id="n1"))
    assert source.read().requested[Command.VALVE] and source.poll_interval_s == 1
    time.sleep(0.1)
    assert not source.read().requested[Command.VALVE]


def test_no_command_while_the_plc_is_offline(aws, aws_client):
    aws.reply = shadow(age=60, pc=0, vc=0, ci=0, co=0)
    aws_client.put("/api/settings", json={"source": "aws", "signIn": "access_key", "thingName": "NJ-S7-1200"})
    assert aws_client.post("/api/water/pump", json={"on": True}).status_code == 503 and not hasattr(aws, "sent")


def test_old_data_means_the_plc_is_offline():
    state = LiveState("aws", stale_after_s=20)
    state.update(aws_shadow.parse_shadow(shadow(age=60)))
    assert not state.online and state.problem == "The PLC has stopped sending data"


def test_energy_is_not_counted_twice_for_the_same_message():
    state = LiveState("aws", stale_after_s=20)
    for _ in range(3):
        state.update(aws_shadow.parse_shadow(shadow()))
    assert state.meters["ceb"].kwh == 0


def test_secret_is_never_returned_or_written_to_the_file(aws_client, tmp_path):
    reply = aws_client.get("/api/settings").text
    assert "AKIA…MPLE" in reply
    for text in (reply, (tmp_path / "settings.json").read_text()):
        assert "not-a-real-secret" not in text and "IOSFODNN7" not in text
    assert "not-a-real" not in repr(AwsKeys("AKIA", "not-a-real"))


def test_empty_key_fields_keep_the_saved_keys(aws_client, store):
    aws_client.put("/api/settings", json={"source": "simulation", "signIn": "access_key", "region": "eu-west-1", "thingName": "Other"})
    assert store.load() == AppSettings("simulation", "Other", "access_key", region="eu-west-1")
    assert store.load_keys().secret_access_key == "not-a-real-secret"


def test_removing_the_keys(aws_client, store):
    assert aws_client.delete("/api/settings/keys").json()["savedKeyId"] is None
    assert store.load_keys() is None
    assert "not set up" in aws_client.get("/api/system/status").json()["problem"]


@pytest.mark.parametrize("change, message", [
    ({"region": "Sydney"}, "Region"), ({"thingName": "a b"}, "Thing name"),
    ({"accessKeyId": "AKIAIOSFODNN7EXAMPLE"}, "both"), ({}, "Enter the access key"),
    ({"signIn": "certificate", "endpoint": "evil.example"}, "AWS IoT address"),
    ({"signIn": "certificate", "endpoint": "abc-ats.iot.ap-southeast-2.amazonaws.com", "certificateFolder": "Z:/none"}, "folder"),
])
def test_form_mistakes_are_explained(client, change, message):
    form = {"source": "aws", "signIn": "access_key", "region": "ap-southeast-2", "thingName": "NJ-S7-1200"} | change
    reply = client.put("/api/settings", json=form)
    assert reply.status_code == 400 and message in reply.json()["detail"]


@pytest.mark.parametrize("reply, ok, message", [
    (shadow(), True, "Connected. The PLC sent data 3 seconds ago"),
    (shadow(age=90), False, "last sent data 90 seconds ago"),
    (EndpointConnectionError(endpoint_url="x"), False, "internet"),
    (ClientError({"Error": {"Code": "ForbiddenException"}, "ResponseMetadata": {"HTTPStatusCode": 403}}, "x"), False, "secret access key"),
    (ClientError({"Error": {"Code": "ResourceNotFoundException"}, "ResponseMetadata": {}}, "x"), False, "No shadow found"),
])
def test_connection_test(aws, aws_client, reply, ok, message):
    aws.reply = reply
    result = aws_client.post("/api/settings/test", json={"source": "aws", "signIn": "access_key", "region": "ap-southeast-2", "thingName": "NJ-S7-1200"}).json()
    assert result["ok"] is ok and message in result["message"]


@pytest.mark.parametrize("status, message", [(403, "iot:GetThingShadow"), (404, "No shadow found"), (500, "AWS error 500")])
def test_certificate_errors_are_explained(status, message):
    reader = aws_sign_in.CertificateReader.__new__(aws_sign_in.CertificateReader)
    reader._url, reader._thing_name = "https://x", "NJ-S7-1200"
    reader._http = type("Http", (), {"request": lambda *_, **__: type("Reply", (), {"status": status}), "clear": lambda _: None})()
    with pytest.raises(SourceError, match=message):
        reader.fetch()


def test_certificate_folder_without_files(tmp_path):
    with pytest.raises(SourceError, match="AmazonRootCA1.pem"):
        aws_sign_in.CertificateReader("x", "y", tmp_path)


def test_command_bits_from_the_plc():
    s = aws_shadow.parse_shadow(shadow(pc=0, vc=1, ci=0, co=1))
    assert not s.on[Command.PUMP] and not s.requested[Command.PUMP]  # relay signal without a command: the pump is off
    assert aws_shadow.parse_shadow(shadow(pc=1)).on[Command.PUMP]
    assert not aws_shadow.parse_shadow(shadow(pc=1, pr=0)).on[Command.PUMP]
    assert s.requested[Command.VALVE] and s.requested[Command.LIGHT_OUTDOOR]
