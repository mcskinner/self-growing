"""On-demand OAuth helper; credentials remain inside Pi's SDK and storage."""

import asyncio
import json
import os
from uuid import uuid4

from fastapi import HTTPException

from backend.pi import ROOT


async def helper(mode):
    return await asyncio.create_subprocess_exec(
        os.environ.get("NODE_BIN", "node"),
        "--experimental-strip-types",
        str(ROOT / "scripts" / "pi-login.mjs"),
        mode,
        cwd=ROOT,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,  # Raw provider exceptions must not reach logs.
        limit=256 * 1024,
    )


async def reap(process):
    if process.returncode is None:
        try:
            process.terminate()
        except ProcessLookupError:
            pass
        try:
            await asyncio.wait_for(process.wait(), 3)
        except TimeoutError:
            process.kill()
            await process.wait()


class Login:
    def __init__(self):
        self.state = {"status": "idle"}
        self.id = None
        self.active = False
        self.task = None
        self.process = None
        self.pending = {}

    def snapshot(self):
        return {**self.state, "id": self.id, "active": self.active}

    async def providers(self):
        process = None
        try:
            process = await helper("providers")
            async with asyncio.timeout(20):
                output, _ = await process.communicate()
            providers = json.loads(output)["providers"]
            return {"providers": providers}
        except Exception:
            raise HTTPException(
                503, "Pi login helper unavailable. Try npm ci or terminal login."
            ) from None
        finally:
            if process:
                await reap(process)

    def start(self, provider):
        if self.active:
            raise HTTPException(409, "A login is already running; reconnect or cancel it")
        self.active = True  # Reserve before yielding, serializing with chat/session operations.
        self.id = uuid4().hex
        self.state = {"status": "running", "provider": provider}
        self.task = asyncio.create_task(self.run(provider))
        return self.snapshot()

    async def run(self, provider):
        try:
            self.process = await helper(provider)
            async with asyncio.timeout(610):
                while line := await self.process.stdout.readline():
                    event = json.loads(line)
                    if "state" in event:
                        self.state = {**event["state"], "provider": provider}
                    elif event.get("reply") in self.pending:
                        future = self.pending.pop(event["reply"])
                        if not future.done():
                            future.set_result(event.get("ok") is True)
                await self.process.wait()
            if self.state["status"] == "running":
                self.state = {"status": "error", "error": "Login ended before completion."}
        except asyncio.CancelledError:
            if self.state["status"] == "running":
                self.state = {"status": "cancelled"}
            raise
        except Exception:
            self.state = {"status": "error", "error": "Login failed or expired. Please retry."}
        finally:
            if self.process:
                await reap(self.process)
            self.process = None
            for future in self.pending.values():
                if not future.done():
                    future.set_result(False)
            self.pending.clear()
            self.active = False

    async def answer(self, login_id, prompt_id, value):
        prompt = self.state.get("prompt", {})
        if not self.active or login_id != self.id or prompt_id != prompt.get("id"):
            raise HTTPException(409, "Stale login prompt; refresh the login status")
        if prompt.get("type") == "select" and value not in {
            option["id"] for option in prompt.get("options", [])
        }:
            raise HTTPException(422, "Invalid selection")
        process = self.process
        command_id = uuid4().hex
        future = asyncio.get_running_loop().create_future()
        self.pending[command_id] = future
        try:
            process.stdin.write(
                (
                    json.dumps(
                        {"type": "answer", "id": command_id, "promptId": prompt_id, "value": value}
                    )
                    + "\n"
                ).encode()
            )
            await process.stdin.drain()
            async with asyncio.timeout(5):
                accepted = await asyncio.shield(future)
            if not accepted:
                raise HTTPException(409, "Stale login prompt; refresh the login status")
        except (OSError, TimeoutError, AttributeError):
            raise HTTPException(
                409, "Login is no longer accepting input; refresh its status"
            ) from None
        finally:
            self.pending.pop(command_id, None)
        return self.snapshot()

    async def cancel(self, login_id=None):
        if login_id is not None and login_id != self.id:
            raise HTTPException(409, "The login changed; refresh its status")
        if self.task and not self.task.done():
            self.task.cancel()
            try:
                await self.task
            except asyncio.CancelledError:
                pass
            # A task cancelled before its coroutine starts never enters run's finally.
            self.active = False
            if self.state["status"] == "running":
                self.state = {"status": "cancelled"}
        return self.snapshot()
