"""Only the desktop app that started the server can stop it by closing."""


def test_only_the_owner_key_stops_the_server(client, monkeypatch):
    stopped = []
    client.app.state.stop = lambda: stopped.append(True)
    assert client.post("/api/system/app-closed").status_code == 403           # no key set at all
    monkeypatch.setenv("NJ_OWNER_KEY", "only-the-app-knows")
    assert client.post("/api/system/app-closed", headers={"X-Owner-Key": "guess"}).status_code == 403
    assert stopped == []
    assert client.post("/api/system/app-closed", headers={"X-Owner-Key": "only-the-app-knows"}).status_code == 200
    assert stopped == [True]
