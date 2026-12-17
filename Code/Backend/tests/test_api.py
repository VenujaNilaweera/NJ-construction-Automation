"""The HTTP API with the simulated plant."""
import time

from app.sources import simulator


def test_five_meters_in_ui_shape(client):
    meters = client.get("/api/energy/meters").json()
    assert [m["id"] for m in meters] == ["ceb", "gen", "ac", "solar", "car"]
    assert set(meters[0]) == {"id", "name", "kind", "kw", "v", "a", "hz", "pf", "kva", "kwh", "lost"}


def test_pump_command_then_feedback(client, monkeypatch):
    monkeypatch.setattr(simulator, "FEEDBACK_DELAY_S", 0.3)
    pump = client.post("/api/water/pump", json={"on": True}).json()["pump"]
    assert pump["commandOn"] and not pump["running"]  # the contactor has not confirmed yet
    time.sleep(1.5)
    assert client.get("/api/water/state").json()["pump"]["running"]


def test_trip_resets_the_request_and_the_pump_can_start_again(client, monkeypatch):
    monkeypatch.setattr(simulator, "FEEDBACK_DELAY_S", 0.0)
    client.post("/api/water/pump", json={"on": True})
    client.post("/api/system/simulation/pump-trip", params={"tripped": True})
    pump = client.get("/api/water/state").json()["pump"]
    assert pump["tripAlarm"] and not pump["commandOn"] and not pump["running"]
    assert {a["id"]: a["active"] for a in client.get("/api/alarms").json()}["pump"]

    client.post("/api/system/simulation/pump-trip", params={"tripped": False})
    assert client.post("/api/water/pump", json={"on": True}).json()["pump"]["running"]


def test_light_command(client):
    item = client.post("/api/lights/outdoor", json={"on": True}).json()
    assert item["on"] and "commanded" not in item
    assert client.post("/api/lights/garage", json={"on": True}).status_code == 404


def test_status(client):
    status = client.get("/api/system/status").json()
    assert status["source"] == "simulation" and status["plcOnline"] and not status["cloudOnline"]
    assert status["problem"] is None


def test_other_host_names_are_refused(client):
    assert client.get("/api/system/health", headers={"Host": "evil.example"}).status_code == 400
