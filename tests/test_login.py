import asyncio
import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import backend.app as app_module
import backend.login as login_module
from backend.app import Chat
from backend.login import Login


class FakeHelper:
    def __init__(self, mode):
        self.mode = mode
        self.returncode = None
        self.stdout = asyncio.StreamReader()
        self.stdin = SimpleNamespace(write=self.write, drain=self.drain)
        if mode != "providers":
            self.emit(
                {
                    "state": {
                        "status": "running",
                        "prompt": {
                            "id": "prompt-one",
                            "type": "select",
                            "message": "Account",
                            "options": [{"id": "one", "label": "One"}],
                        },
                    }
                }
            )

    def emit(self, record):
        self.stdout.feed_data((json.dumps(record) + "\n").encode())

    def write(self, data):
        command = json.loads(data)
        self.emit({"reply": command["id"], "ok": True})
        self.emit({"state": {"status": "done"}})
        self.returncode = 0
        self.stdout.feed_eof()

    async def drain(self):
        pass

    async def communicate(self):
        self.returncode = 0
        return json.dumps({"providers": [{"id": "example", "name": "Example"}]}).encode(), b""

    async def wait(self):
        return self.returncode

    def terminate(self):
        self.returncode = -15
        self.stdout.feed_eof()

    def kill(self):
        self.terminate()


@pytest.fixture
def client(monkeypatch):
    chat = Chat()
    login = Login()

    async def restore():
        chat.session_id = "test"

    async def helper(mode):
        return FakeHelper(mode)

    monkeypatch.setattr(chat, "restore", restore)
    monkeypatch.setattr(app_module, "chat", chat)
    monkeypatch.setattr(app_module, "login", login)
    monkeypatch.setattr(login_module, "helper", helper)
    with TestClient(app_module.app) as client:
        yield client


def wait_for_prompt(client):
    for _ in range(100):
        state = client.get("/api/login").json()
        if state.get("prompt"):
            return state
    raise AssertionError("No login prompt")


def test_login_reconnect_duplicate_start_answers_and_run_serialization(client):
    assert client.get("/api/login/providers").json()["providers"][0]["id"] == "example"
    assert client.post("/api/login/start", json={"provider": "unknown"}).status_code == 422
    assert client.post("/api/login/start", json={"provider": "example"}).status_code == 202
    state = wait_for_prompt(client)
    assert client.get("/api/login").json() == state  # Read-only reconnect, no new flow.
    assert client.post("/api/login/start", json={"provider": "example"}).status_code == 409
    assert client.post("/api/chat", json={"message": "hello"}).status_code == 409
    assert client.post("/api/session/new").status_code == 409
    assert client.post("/api/session/switch", json={"sessionId": "other"}).status_code == 409
    assert client.post("/api/prepare-reload").status_code == 409
    answer = {"loginId": state["id"], "promptId": state["prompt"]["id"], "value": "one"}
    assert client.post("/api/login/answer", json={**answer, "promptId": "old"}).status_code == 409
    assert client.post("/api/login/answer", json={**answer, "value": "bad"}).status_code == 422
    assert client.post("/api/login/answer", json=answer).status_code == 200
    assert client.post("/api/login/answer", json=answer).status_code == 409
    assert client.get("/api/login").json()["status"] == "done"
    assert not app_module.login.active


def test_login_blocked_during_run_or_reload_and_cancel_is_flow_scoped(client):
    app_module.chat.busy = True
    assert client.post("/api/login/start", json={"provider": "example"}).status_code == 409
    app_module.chat.busy = False
    app_module.chat.reloading = True
    assert client.post("/api/login/start", json={"provider": "example"}).status_code == 409
    app_module.chat.reloading = False
    client.post("/api/login/start", json={"provider": "example"})
    state = wait_for_prompt(client)
    assert client.post("/api/login/cancel", json={"loginId": "old"}).status_code == 409
    assert (
        client.post("/api/login/cancel", json={"loginId": state["id"]}).json()["status"]
        == "cancelled"
    )
    assert client.post("/api/login/start", json={"provider": "example"}).status_code == 202


def test_new_login_routes_preserve_host_origin_boundaries(client, monkeypatch):
    monkeypatch.setenv("WEB_PORT", "5177")
    for method, path, body in [
        ("GET", "/api/login", None),
        ("GET", "/api/login/providers", None),
        ("POST", "/api/login/start", {"provider": "example"}),
        ("POST", "/api/login/answer", {"loginId": "x", "promptId": "y", "value": "z"}),
        ("POST", "/api/login/cancel", {"loginId": "x"}),
    ]:
        assert (
            client.request(
                method, path, json=body, headers={"Origin": "https://evil.example"}
            ).status_code
            == 403
        )
        assert (
            client.request(method, path, json=body, headers={"Host": "evil.example"}).status_code
            == 400
        )
    assert client.get("/api/login", headers={"Origin": "http://127.0.0.1:5177"}).status_code == 200


def test_real_helper_provider_discovery_is_oauth_only_and_does_not_write_credentials(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PI_CODING_AGENT_DIR", str(tmp_path))
    monkeypatch.setenv("PI_OFFLINE", "1")

    async def run():
        login = Login()
        providers = (await login.providers())["providers"]
        assert any(provider["id"] == "anthropic" for provider in providers)
        assert all(set(provider) == {"id", "name"} for provider in providers)
        assert json.loads((tmp_path / "auth.json").read_text()) == {}
        login.start("unsupported-fixture")
        await login.task
        assert not login.active
        assert login.state["status"] == "error"

    asyncio.run(run())


def test_helper_failure_is_sanitized_and_releases_reservation(monkeypatch):
    async def helper(_mode):
        raise RuntimeError("PRIVATE_REFRESH_TOKEN")

    monkeypatch.setattr(login_module, "helper", helper)

    async def run():
        login = Login()
        login.start("example")
        await login.task
        assert not login.active
        assert login.state["status"] == "error"
        assert "PRIVATE" not in json.dumps(login.snapshot())
        with pytest.raises(Exception) as error:
            await login.providers()
        assert "PRIVATE" not in str(error.value)
        login.start("example")
        await login.cancel(login.id)  # Cancellation before run() has started.
        assert not login.active
        assert login.state == {"status": "cancelled"}

    asyncio.run(run())
