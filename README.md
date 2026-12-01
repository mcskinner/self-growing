# Self-growing

Start small. Grow something strange.

Self-growing is an experiment in software you shape from inside: a local app with an
embedded Pi chat, where the agent changes the very app you're using. Ask for what you
need, try it, and let the useful parts take root.

## Two ways in

- **[`starter`](https://github.com/mcskinner/self-growing/tree/starter)** is the minimal
  starter kit: chat, a local launcher, and room to grow your own thing.
- **`trunk`** (this branch) is the workshop: the app we use to build and explore the project
  itself. It can grow tools and experiments without making every new starter inherit them.

These are different forms of the app, not development and release stages. There is no
promise that everything on `trunk` will eventually merge into `starter`. Useful capabilities
can travel between them without the branches having to converge.

Other offshoots include
**[`markdown-comments`](https://github.com/mcskinner/self-growing/tree/markdown-comments)**,
a Markdown reader with anchored annotations and side-by-side chat. The larger experiment
is learning how to exchange adaptations: an explanation of a transformation, backed by
its application history and code diffs. That's a direction to explore, not an implemented
plugin protocol. The first file-based experiment is in the
**[adaptation lab](adaptations/README.md)**: extract a minimal description, apply it to a
fresh starter, record feedback and diffs, and evaluate the result. Its prospective plan
is in [`experiments/adaptation-loop/protocol.md`](experiments/adaptation-loop/protocol.md).

The **[working wiki](docs/wiki/index.md)** maps the ideas, open questions, and evidence
behind the project. It's evolving synthesis, not a roadmap or specification.
See the **[roadmap](ROADMAP.md)** for current priorities and links to implementation issues.

The installer below starts you from `starter`. To work in the workshop instead, pass
`--branch trunk` to the piped installer with a separate `--dir PATH`, or clone this branch
and run `./install.sh` locally. Existing installations keep their current branch and edits.

## Try the workshop from a checkout

To try this branch (not the smaller `starter` kit):

```sh
git clone --branch trunk https://github.com/mcskinner/self-growing.git self-growing-workshop
cd self-growing-workshop
./install.sh
```

Use macOS, Linux, or WSL with Git installed; setup provisions missing tools as
explained below. If you already have Pi credentials, they are reused. If Pi is
already installed but you have not logged in, use `./install.sh --login` instead:
choose `/login` in Pi, then **Ctrl+D** to continue into the app. Terminal login is
the recommended setup path; the workshop's browser login is experimental.

Open the URL printed by the launcher (usually `http://127.0.0.1:5173`). Confirm the
header says **Connected**, then send a small request such as “Reply with ready; do
not change files.” A model request may incur provider charges. A successful reply
is the first-run acceptance check—not just a successful login page.

If login or a provider request fails, stop the launcher, run `./install.sh --login`,
and retry with a model your provider account can access. `PI_MODEL` below selects
the model; logging in to a provider does not change an explicit model selection.
Do not paste credentials or authorization codes into chat. If the page cannot
connect, keep the launcher terminal open and check its errors and printed URL.

For an existing checkout, stop the app before `git pull --ff-only`, then rerun
`./install.sh` to update dependencies. The installer itself does not pull updates.

## Start

The installer can clone the repository and launch the stack for you:

```sh
curl -fsSL https://raw.githubusercontent.com/mcskinner/self-growing/starter/install.sh | sh
```

The installer clones [`mcskinner/self-growing`](https://github.com/mcskinner/self-growing).
It needs Git and uses `~/.local/share/self-growing` by default; pass `--dir PATH`
to choose another directory. Repeated runs reuse that checkout without pulling updates,
switching branches, or overwriting local edits. Only pipe installer code you trust into a shell;
you can download and inspect the script first instead.

Already have a checkout? Run `./install.sh` there—no repository URL is needed.

On **macOS or Linux (including WSL)**, the launcher reuses installed tools or provisions
missing Node.js, [uv](https://docs.astral.sh/uv/), and [Pi](https://pi.dev) under the gitignored
`.local/tools/` directory. No `sudo`, Python installation, `make`, or shell-profile changes
are required. Downloads require internet access, `curl`, and `tar`; Node downloads are
SHA-256 checked. The launcher runs uv's official installer and npm package install scripts,
so only run it from a repository you trust.

If Pi was just installed, it opens for interactive setup: use `/login`, then **Ctrl+D** to
continue. The app opens in your browser once both servers are ready. Keep the terminal
open; **Ctrl+C** stops the stack. Running the launcher again reuses an instance already
started by this launcher in the same checkout instead of reinstalling its dependencies.

Already installed Pi? Its existing login is reused. Use `./install.sh --login` to open Pi's
terminal login flow first, or `./install.sh --no-login` when credentials are already configured.
The workshop also offers **experimental** browser-guided OAuth through the header's
**Pi login** person icon. Its real-account handoff remains unresolved; use terminal
login for reliable setup. See [browser login](docs/browser-login.md) for details.
`./install.sh --no-open` starts without opening a browser. The piped installer accepts the
same flags, plus `--branch REF` (default: `starter`), `--dir PATH`, and `--repo URL` for forks. The local installs are reused on
later launches; run `./install.sh` again after closing the terminal.

Prefer starting with Pi? Install Pi, log in, open this checkout in Pi, and ask it to help
run `./install.sh --no-login`. No browser-side provider credentials are needed.
With uv, Node.js 22.19+, and Pi already on your PATH, `make dev` remains available.
The RPC integration is tested with Pi 1.5.0; that is the launcher's pinned Pi version.

For example: “Turn this into a simple meal planner, keeping the chat available.”

Pi uses its existing credentials and default model. Provider credentials stay server-side;
experimental browser login may display authorization links and one-time device codes.
To choose a model explicitly:

```sh
PI_MODEL='your-provider/your-model' ./install.sh
```

Occupied default ports are skipped automatically. To require specific ports instead:

```sh
WEB_PORT=5177 API_PORT=8107 ./install.sh
```

`PI_BIN` can point to a different Pi executable. Python is pinned to the 3.13 series;
uv can install it if needed. Ctrl+C stops the dev servers.

## Read project docs and quote into chat

The folder icon opens **Project docs**, a right-side drawer listing Markdown under `docs/`.
It overlays either full-screen chat or the reader without resizing the layout. Choose a
file to close the drawer and read it beside chat; Escape or the backdrop dismisses the drawer.
Files must be UTF-8 `.md` or `.markdown`, at most 2 MB. Reading never imports, edits, or
adds metadata to the original. Hidden entries and symlinks are omitted from the tree;
document reads and relative Markdown links stay within `docs/` after path resolution.

Select a passage in the reader, then use **Add to chat** beside the highlight. It appends
an editable blockquote and source path to the current chat draft, preserving existing text,
and focuses the composer at the end. Nothing is sent until you send it. Escape dismisses
the selection action. This is quoting, not a persistent annotation or comment system.

The reader stays open when switching chats and remembers its path for this browser tab.
Drag the desktop divider, or focus it and use Left/Right (Home/End for limits), to resize;
narrow screens stack chat above the reader. **Close document** restores chat alone.
Documents refresh after agent work; a failed load offers Retry. Images and embedded
resources are omitted; external HTTP(S) links open only when clicked. This remains a
trusted, local-only app, not a hosted filesystem sandbox.

## How it works

- **React + Vite** provide the app shell and live frontend updates.
- A small **Lit web component** renders Markdown replies. Thinking and tool activity are
  hidden by default; enable them under **Settings**. Only unrecovered provider failures
  are shown as errors; internal retry attempts stay out of the way.
  This is a purpose-built RPC mirror, not the full `pi-web-ui` package or a terminal emulator.
- **FastAPI** starts `pi --mode rpc` in this repository for each turn. Pi resumes the
  same session, runs its normal coding tools, and exits after `agent_settled`.
  An additional short-lived process restores history when the backend starts.
- **Server-sent events** mirror the current conversation to the browser. Refreshing or
  disconnecting the browser does not stop the turn. Send while Pi is working to steer it
  at the next tool/turn boundary. Stop explicitly with the square button; undelivered
  steering is returned to a paused outbox.
- **Pi's session files** in `.local/sessions/` hold conversation state. There is no second
  conversation database and no agent process kept alive between sends. **New chat** starts
  a fresh session without deleting the old one; `.local/active-session` remembers the selection.
  **Chats** opens a recent-conversations drawer, titled from each conversation's first message.
  Switching is available when idle, with no unsent messages. Each chat keeps its own browser-tab
  draft and outbox; refreshing reopens the selected conversation. Saved session files are read
  for discovery, but only Pi changes their contents.
  The context meter shows Pi's reported usage, updated after replies and compaction.
- **`scripts/dev.py`** watches Python files and restarts the backend only after a turn
  finishes. React/CSS edits hot-update; web component edits reload the page. Drafts survive
  page reloads, along with the cursor position and input focus. An in-flight message whose
  delivery cannot be confirmed is held for explicit retry, never silently resent after a reload.
  Changes to dependencies or dev-server configuration require restarting `make dev`.

The browser is deliberately just a view: Pi—not a browser-side agent—owns tool execution,
provider access, retries, compaction, and context. `AGENTS.md` tells it how this app works.

## Commands

```sh
./install.sh  # Provision missing tools, install dependencies, and open the local app
make dev      # Install dependencies and start both dev servers
make check    # Ruff lint/format checks + wiki links/index + TypeScript
make test     # Backend and frontend logic tests (no model calls)
make build    # Type-check and build the frontend
make format   # Format/lint-fix Python
```

For isolated reader UI checks, see [browser verification](docs/browser-verification.md)
for browser setup, `npm run verify:reader`, platform limitations, and evidence boundaries.

## Intentionally limited

This is **trusted, local-only software**, not a hosted service. The agent can run arbitrary
commands with your user permissions, including outside this repository. Loopback binding,
Host checks, and Origin checks reduce browser attacks; they are not a sandbox. Do not expose
these servers through a tunnel or public interface. Use Git to review and recover changes.
Project-local Pi resources are explicitly trusted (`--approve`).

Git does not ship `.local/` (including saved chats), installed dependencies, builds,
`.env` files, or root `auth.json`/`credentials.json`. Pi's normal credential store
lives outside the checkout unless you explicitly select another profile. Share a
Git checkout, not an archive of your working directory; never force-add local state.
These ignore rules do not remove files already committed to Git history.

One selected conversation and one turn at a time; no background agents. No accounts, uploads, model picker,
artifacts panel, or project management. Unsupported extension dialogs are cancelled rather
than silently approved. TUI-only slash commands aren't supported; configure/login using Pi
in your terminal. After compaction, a backend restart shows Pi's current conversation context,
not an archival transcript. Stopping the whole dev server interrupts active work; completed
messages remain saved. Use **New chat** for a fresh conversation or **Chats** to reopen an older
one. Search, rename, deletion, and branching are intentionally not part of the history drawer.

`make build` produces static assets only; production hosting is deliberately not included.
