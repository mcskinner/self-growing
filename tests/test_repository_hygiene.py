"""Keep machine-local state out of a Git-based handoff; never read credential files."""

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRIVATE_DIRS = (".local/", ".venv/", "node_modules/", "dist/", ".pytest_cache/", ".ruff_cache/")


def test_private_state_is_ignored_and_not_tracked():
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    for name in filter(None, tracked):
        assert not name.startswith(PRIVATE_DIRS), f"Machine-local file is tracked: {name}"
        assert name not in {"auth.json", "credentials.json", ".env"}
        assert not (name.startswith(".env.") and name != ".env.example")

    examples = [
        ".local/sessions/private.jsonl",
        ".local/browser-verification/login/390.png",
        ".venv/bin/python",
        "node_modules/package/index.js",
        "dist/index.html",
        ".env",
        ".env.local",
        "auth.json",
        "credentials.json",
    ]
    ignored = (
        subprocess.check_output(
            ["git", "check-ignore", "--no-index", "--stdin"],
            input="\n".join(examples).encode(),
            cwd=ROOT,
        )
        .decode()
        .splitlines()
    )
    assert set(ignored) == set(examples)
    example = subprocess.run(
        ["git", "check-ignore", "--no-index", ".env.example"], cwd=ROOT, capture_output=True
    )
    assert example.returncode == 1  # Public placeholder examples can still be committed.
