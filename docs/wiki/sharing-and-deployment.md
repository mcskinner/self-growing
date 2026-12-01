# Sharing and deployment beyond local installation

Status: exploratory work track proposed by the owner; not an implementation plan or a change to the current trusted-local app.

## Let people use what someone else grew

Self-growing software need not require every viewer to install a coding environment or become a builder. The owner proposed several related ways to share an app:

- **Immutable demo:** host a version of this app in containers so visitors can explore the experience read-only without changing or breaking the shared app. What remains interactive, especially chat, needs clarification. An immutable image alone does not prevent writes to mounted data, external side effects, or unsafe tool execution; read-only behavior needs actual execution boundaries.
- **Ship without chat:** distribute the useful grown application with its builder chat removed. Removing the visible pane is not the same as removing backend editing/tool-execution capabilities. This separates the app people use from the environment that grows it.
- **Fork to grow:** let someone take another person's app as their own starting point, then enable a builder in their own environment. Forking the whole app complements [capability exchange](adaptations-and-capability-exchange.md), which transfers selected transformations. What travels with a fork—code, data, history, configuration, workflows—should be explicit; secrets and private conversations should not travel by default.
- **Contributor and viewer access:** reusable RBAC/access-control foundations for projects with multiple contributors, distinguishing who may view the app from who may invoke chat to modify it. Proposing, approving, and executing changes may also be different authorities. Checks must govern backend actions, not merely hide UI controls.
- **Persistence and workflows:** support durable application data and operational workflows beyond one local workspace. Storage lifecycle, deployment updates, migrations, backups, and background work become relevant; no particular database or orchestration system is selected here.

## Separate forms, optional capabilities

A read-only demo, a chat-free published app, and a collaborative builder are different deployment forms, not necessarily stages everyone must adopt. They could share code without sharing credentials, mutation privileges, or persistence assumptions. Keep these possibilities separate from the [minimal starter](minimal-core-and-workshop.md); do not turn the kit into a hosted multi-user platform by default.

## Shared infrastructure with user-owned Pi accounts

The owner asked whether users could authenticate their own Pi instances while sharing hosting infrastructure. The discussion separated two identities: **app identity** authorizes access to a workspace; **provider identity** supplies Pi's model access and billing. Provider login alone does not establish app authorization. Per-user credentials also do not establish execution isolation.

Browser-guided login can remain a bounded capability: a login helper and subsequent Pi CLI RPC processes use the same selected private Pi profile. Pi's `PI_CODING_AGENT_DIR` provides profile separation; sessions and working directories also need separate ownership. This is a possible extension of the proposed login flow, not implemented multi-tenancy. Hosted OAuth callback routing, simultaneous flows, refresh coordination, and provider permission for hosted use still require validation.

The assistant outlined three architectural options, not a selected design:

- **Per-user processes/profiles on a shared host:** inexpensive logical separation for trusted users. Processes with the same OS permissions and arbitrary shell access can still read other profiles or modify shared code; directories alone are not a tenant security boundary.
- **Isolated workspace workers behind a shared service:** share frontend, routing, infrastructure, and immutable base images, while isolating credentials, sessions, writable checkouts, and execution. Containers or hardware-virtualized guests can provide different boundaries. The assistant favored evaluating this shape for hosted coding agents, initially one user per workspace; the owner has not chosen it.
- **User-hosted Pi with a shared web service:** an authenticated connector keeps credentials and execution on the user's machine. This reduces server-side custody/execution risk but introduces installation, connectivity, and transport work.

All hosted options need backend authorization for chat, event streams, documents, and login operations—not just UI restrictions. Workers must not inherit deployment-wide provider credentials or gain access to other tenants' files, host control sockets, or a shared writable application checkout. Resource limits and network controls remain necessary. Independent app forks fit workspace isolation more cleanly than several users mutating one shared deployment; collaborative permissions and deployment authority remain separate questions.

### Execution boundaries and operational tradeoffs

“Sandbox” is an umbrella term, not a fourth virtualization technology. A restricted-process sandbox, container, VM, and microVM were discussed as these more specific choices:

| Mechanism | Boundary and benefit | Main tradeoff |
| --- | --- | --- |
| Restricted-process sandbox | OS permissions, syscall and filesystem/network restrictions; low overhead | Restricting arbitrary development commands safely without breaking tools is difficult |
| Container | Shared host kernel, namespaces and resource controls; mature packaging and good density | Shared-kernel exposure; unsafe privileges or mounts can defeat isolation |
| VM | Separate guest kernel with hardware virtualization; broad compatibility and stronger separation | Generally more memory, image, startup, and system-management overhead |
| MicroVM | Hardware virtualization with a minimal device surface; potentially lower overhead and faster startup | More specialized image, storage, networking, lifecycle, and diagnostic machinery |

These are tendencies, not security guarantees. Container packaging can run inside a VM/microVM; the choices are not mutually exclusive. MicroVMs are attractive for hostile-code execution, not a general replacement for containers. Managed hardware-virtualized workers were suggested for public unrestricted agents; no security evaluation has been performed here.

The difficult part is a durable workspace service, not merely booting a small guest: virtualization-capable hosts; maintained toolchain images; persistent repositories, uncommitted edits, sessions and credentials; crash recovery; controlled outbound networking and private app previews; idle shutdown/resume; capacity and duplicate-run management; host/guest patching and diagnostics. Fast guest boot does not imply fast workspace readiness. Neither hardware isolation nor immutable images automatically solve credential handling, app authorization, network abuse, or control-service security.

### Managed-service leads, not evaluated dependencies

The assistant offered these offhand examples; current architecture, features, pricing, and suitability were **not independently audited**:

- [E2B](https://e2b.dev): described as Firecracker-based managed agent sandboxes.
- [Daytona](https://www.daytona.io): agent/development workspace tooling; verify the execution boundary for the particular deployment.
- [Modal](https://modal.com): managed sandboxes described as using gVisor rather than microVMs, illustrating another isolation approach.
- [Fly.io Machines](https://fly.io/docs/machines/): described as Firecracker-based VMs with lifecycle, volume, and networking primitives; more workspace management remains the application's responsibility.

Evaluation should check maximum runtime, durable storage, reconnect/resume behavior, arbitrary subprocesses and long turns, private preview access, and credential handling. An ephemeral execution sandbox is not automatically a persistent Pi workspace. Using a managed microVM-backed workspace and building a microVM platform are substantially different commitments.

## Questions

How does a visitor move from trying an app to forking it? Which resources are per visitor, per fork, or shared? Can an immutable demo offer an isolated disposable mutation experience instead of changing the shared instance? How is a fork updated without exposing its private data? Which deployment/access/persistence capabilities can themselves be optional adaptations?

Related: [self-growing software](self-growing-software.md), [control plane and agency](control-plane-and-agency.md), and [pluggable principles](pluggable-principles.md). Source: the owner's sharing/deployment proposal in this chat. No hosting, authentication, RBAC, persistence, or workflow infrastructure was added by this note; the running app remains trusted and local-only.
