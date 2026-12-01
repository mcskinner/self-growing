# Roadmap

Last reviewed: 2026-11-15

This is the source of truth for current project priorities, not a release schedule.
Issues hold scope, acceptance criteria, and implementation discussion; the
[wiki](docs/wiki/index.md) holds exploratory ideas and evidence. Workshop priorities
do not imply that every capability belongs in the minimal starter.

## Next

- [#2: Browser-guided Pi login](https://github.com/mcskinner/self-growing/issues/2).
  Retain the local FastAPI + CLI RPC approach. The local SDK-helper implementation,
  offline CLI 1.5.0/1.5.2 compatibility checks, and mocked browser checks pass;
  [real-account acceptance](docs/browser-login.md) remains pending.
  Keep experimental capabilities, including browser login, on `trunk` for now.
  Before considering a focused transfer to `starter`, validate login through a
  successful CLI-backed chat in a new setup. Local clean-clone and mocked checks
  alone do not satisfy this gate; no starter transfer is currently scheduled.

## Later, in order

1. [#3: Background chat viewing](https://github.com/mcskinner/self-growing/issues/3).
   Keep one conversation running while viewing another. Refine this as a distinct
   increment before implementing simultaneous agents.
2. [#3: Concurrent independent agents](https://github.com/mcskinner/self-growing/issues/3).
   Split into a separate follow-up issue when refining scope.

Sharing/deployment needs a selected first experience before implementation is queued.
Further adaptation experiments and the principle-guided trial remain optional, not
scheduled commitments. The backend migration investigation (#1) remains closed.

## Completed

- [#4: Reproducible browser verification](https://github.com/mcskinner/self-growing/issues/4):
  pinned dependencies, documented provisioning, and clean-source/empty-browser-cache
  verification passed on macOS arm64. See [setup and evidence](docs/browser-verification.md).
  Close the issue after publication.

Update this file when priorities change or work finishes; keep detailed status in issues.
