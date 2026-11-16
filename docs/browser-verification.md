# Isolated reader browser verification

Run from the repository root with Node.js 22.19+ and npm:

```sh
npm ci
npx playwright install chromium
npm run build
npm run verify:reader
```

Playwright is pinned in `package.json` and `package-lock.json`. Browser binaries are
separate from npm packages: install them explicitly, and rerun the install command
when upgrading Playwright. Downloads require network access and several hundred MB
of disk space. Verification itself uses local fixtures and needs no app server,
Pi login, or provider access. Do not start another development server.

Screenshots default to the ignored `.local/browser-verification/reader/` directory
and are overwritten on subsequent runs. To choose build and output directories:

```sh
npm run verify:reader -- dist .local/browser-verification/custom
```

## Platforms and browser provisioning

This check targets Chromium on macOS and Linux (including supported Linux
installations under WSL). The exact OS/architecture must be supported by the pinned
Playwright release; the app launcher's broader platform support does not guarantee
browser-test support. See [Playwright's system requirements](https://playwright.dev/docs/intro#system-requirements).
Native Windows has not been validated for this project check.

On supported Debian/Ubuntu systems, missing browser system libraries can be installed
with `npx playwright install --with-deps chromium`. That may require administrator
access and uses the system package manager; it is not part of normal app startup.
Unsupported distributions and older macOS versions may not run downloaded browsers.

By default Playwright chooses its matching installed browser, without a hardcoded
cache revision. To use a non-default browser cache, set `PLAYWRIGHT_BROWSERS_PATH`
to the same directory during both installation and verification:

```sh
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.local/playwright-browsers"
npx playwright install chromium
npm run verify:reader
```

An explicit executable override is available for an existing compatible Chromium,
including experimentation on older hosts:

```sh
CHROMIUM=/absolute/path/to/chromium npm run verify:reader
```

Custom executables are not guaranteed compatible with the pinned Playwright client;
this is an escape hatch, not a claim of support for obsolete browsers or hosts.

## What it verifies

`scripts/verify-reader.mjs` loads the compiled frontend via intercepted requests at
`https://reader.test/`. It serves build files locally, mocks document/chat/session
APIs and event delivery, and rejects unexpected API or external requests.

Scenarios include Markdown sanitization and relative links, docs drawer selection
and dismissal, error/retry, independent scrolling, keyboard/pointer resizing,
header geometry, full-screen/split transitions, retained composer/draft/split width,
chat switching and mocked send/steer/stop/reply/refresh, and narrow-screen reachability.

This is **not live end-to-end acceptance**: backend filesystem policies, real Pi
turns, native file dialogs, and real provider behavior are not exercised. It is also
not a dedicated quote-to-chat acceptance suite. Backend and frontend logic tests
remain separate (`make test`). Existing frozen adaptation scripts and patches keep
their historical dependency assumptions; this command is the maintained workshop
reader regression check.

## Latest reproducibility check

2026-11-15: passed on macOS 27.2.1 arm64, Node.js 22.23.2, Playwright 1.65.1 and
its default Chromium. Copied current tracked source files into a fresh temporary
directory (no `node_modules` or `dist`), ran `npm ci`, installed Chromium into an
empty `PLAYWRIGHT_BROWSERS_PATH`, built, and passed the full verifier. No preexisting
`/tmp` package installation or browser-cache revision was used. This validates a
clean source/dependency/browser setup on this host, not a fresh OS or Linux trial.
