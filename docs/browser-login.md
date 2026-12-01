# Browser-guided Pi login (experimental)

**Use terminal login for handoff:** `./install.sh --login`, choose `/login`, then
Ctrl+D to continue. Browser login is optional and is not a verified first-run path.

Status: experimental; automated/offline checks pass. The owner reported a
provider success page but an app still waiting for proof; a sanitized backend check
reported Anthropic login `done`, inactive, with no prompt. Owner confirmation of the
updated completion UI and a subsequent live CLI-backed turn remain pending. This is
local onboarding, not app identity, hosted authentication, or tenant isolation.

## Use it

Run `npm ci` after updating this checkout. No second service or launcher change is
needed. In the app header choose the **person icon (Pi login)**, choose a provider,
and start login while chat is idle and unsent messages are cleared.

Open the provider sign-in link. Depending on the provider, Pi may show a device code,
ask for an account selection, or accept a pasted authorization code/redirect URL.
Use only your own account and the provider's genuine sign-in page. Never paste API
keys or access/refresh tokens into this dialog or chat. Secret/API-key prompts
remain terminal-only (`pi`, then `/login`). The SDK's “Claude Pro/Max” label means it
implements that OAuth flow; it is not confirmation of Anthropic's current permission
for third-party subscription use or successful model inference.

Closing the dialog or reloading the page does not cancel the flow or start another
one. Reopen it to reconnect, use **Refresh status**, or choose **Cancel login**.
Status refreshes immediately on returning to the app tab and after an answer;
failed/stalled status requests show a reconnect warning instead of silently waiting.
A login expires after ten minutes. Chat sends, session changes, and automatic Python reloads are blocked while
the helper is active. App shutdown cancels it; login does not survive a backend
restart. A new login can be started after completion/cancellation. Cancellation does
not revoke credentials already saved by a completed provider exchange.

Existing Pi credentials continue to work without logging in again. Login updates
Pi's ordinary server-side credential store (`~/.pi/agent/auth.json`, or the selected
`PI_CODING_AGENT_DIR`). The helper and subsequent CLI RPC connections inherit the
same profile environment. Do not log in or run credential-mutating Pi operations
concurrently from an external terminal against that profile; the app only serializes
its own operations. Custom Pi forks/profile conventions are not validated.

## Implementation boundary

- FastAPI and installed Pi CLI RPC still own chat/session/tool lifecycle.
- `scripts/pi-login.mjs` is an on-demand Node JSONL helper using the exactly pinned
  `@earendil-works/pi-coding-agent@1.5.2` SDK. It creates a `ModelRuntime`, not an
  agent session. Provider discovery offers built-in/configured SDK OAuth-capable
  providers; extension-only providers remain terminal-only because no extensions
  or coding tools are loaded.
- Pi owns OAuth, credential persistence, and refresh. No OAuth implementation,
  terminal scraping, or extension/upstream RPC workaround is added. Pi 1.5.2's
  terminal `pi auth login` command is interactive, not a login RPC API.
- Only explicitly selected links, device codes, non-secret text/manual-code/select
  prompts, and sanitized statuses cross the helper boundary. Credentials and raw
  exceptions never become browser payloads or chat messages. Progress strings and
  secret prompts are not forwarded; helper stderr is discarded rather than logged.
- Answers and cancellation carry a login ID; each answer also carries a single-use
  prompt ID. Callback completion invalidates pending manual input. Read-only polling
  reconnects without replaying start/answer requests.
- Host/Origin checks cover the new routes; login responses are `no-store`. React
  renders provider text as text, login links reject unsafe schemes/userinfo, and
  one-time input is not written to local/session storage.

The SDK is a server-helper development dependency in this workshop, not a frontend
import. `npm ci --omit=dev` is not a supported app-development setup. This change
does not alter the starter branch or install a new global Pi CLI.

## Verification and remaining acceptance

2026-11-15, macOS arm64 / Node.js 22.23.2:

- `make check`, `make test`, `make build`: pass.
- Adapter tests cover manual/device/select interactions, cancellation, expiry,
  callback/manual-input races, stale/duplicate answers, secret rejection, safe URLs,
  credential persistence, and sanitized failures. A native SDK Anthropic browser-flow
  test additionally uses a real local callback server with an intercepted, fake token
  exchange: the callback success page is served, manual proof is dismissed, and
  credentials are saved to an isolated temporary profile. No real account is used.
- Backend tests cover lifecycle cleanup, start/run/reload mutual exclusion, flow IDs,
  reconnect, validation, and Host/Origin protection. Real helper provider discovery
  uses an isolated empty profile; it does not authorize an account.
- An offline fake OAuth flow through SDK 1.5.2 writes credentials to a temporary
  profile. Separate CLI RPC processes using Pi **1.5.2 and 1.5.0** load that profile
  and report the credential-backed provider available. No model prompt or external
  provider request is made. This tests storage compatibility, not a live token.
- `npm run verify:reader` and `npm run verify:login`: pass with isolated compiled UI,
  mocked backend/OAuth, and no app server/provider calls. The login check covers
  desktop/narrow forms, links/codes, select/manual input, reopen/reload without a
  duplicate flow, retained draft/paused sending, success/cancel, code-storage absence,
  safe rendering, callback completion on tab refocus without manual proof, explicit
  status refresh and failure recovery, and control containment. Screenshots are under
  ignored `.local/browser-verification/login/`. See [browser setup](browser-verification.md).

The optional `PI_LOGIN_TEST_CLI=/absolute/path/to/dist/cli.js` environment variable
selects a different CLI build for `tests/browser-login.test.ts`; it is test-only.
Compatibility with other SDK/CLI versions and other host platforms is unvalidated.

### Clean-checkout handoff check

2026-11-15: cloned commit `f08fed0` with `git clone --no-local --single-branch
--branch trunk` into a fresh temporary checkout on macOS arm64. Only committed
files were tested; unrelated working-tree changes were not copied. Node.js 22.23.2,
Python 3.13.2, and uv were already installed on the host.

- `uv sync --frozen` and `npm ci`: pass with new project dependency directories.
- `sh -n install.sh` and `./install.sh --help`: pass. The eight mocked launcher
  tests also pass; no second app server was started.
- `make check`, `make test`, `make build`: pass (61 Python tests, 30 Node tests).
  Launcher-inherited port/profile overrides were unset; provider/model tests use
  isolated fake credentials and offline mode, not the owner's normal profile.
- Installed Chromium into an empty `PLAYWRIGHT_BROWSERS_PATH`, then ran
  `npm run verify:reader` and `npm run verify:login`: both pass.
- The clean checkout's `git status --short` remained empty after validation.
- The committed tree contains no tracked local state, credential files, dependencies,
  or build artifacts. A regression test checks those paths and ignore rules. A
  current-index scan of 340 files found no high-confidence provider-token/private-key
  patterns; this is not a comprehensive secret scan or a Git-history audit.

This validates a clean checkout/dependency/browser setup on this host—not fresh-OS
provisioning, Linux support, another person's account, or a live first chat. Terminal
login and the first successful provider-backed reply remain the second-user check.

### Owner-assisted real-account trial (completion review pending)

1. After this agent turn ends and Python reloads, open Pi login in the running app.
   Use an idle chat and do not run a simultaneous terminal login. A successful login
   intentionally updates your normal Pi account credentials; do not use a disposable
   account unless you intend to replace that provider's saved login.
2. Select a supported provider you want to use, finish its real OAuth flow, and verify
   the success status. Exercise its applicable link/device/manual/select steps.
3. Send a small message in the app with a model from that provider (the selected
   default or `PI_MODEL` must match). Confirm the normal CLI-backed turn succeeds.
   A paid model call may be involved; do not trigger it automatically from a test.
4. Separately retry and cancel a flow; reopen/reload during login and confirm no
   duplicate flow or unexpected chat send. Do not record authorization codes,
   callback URLs containing codes, tokens, or credential files in screenshots/logs.
5. Record only provider name, CLI/SDK versions, sanitized outcome, and limitations.
   Until this trial passes, keep issue #2 open and do not claim live acceptance.
