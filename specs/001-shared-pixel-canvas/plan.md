# Implementation Plan: Direct Shared Pixel Canvas

**Branch**: `main` (actual Git branch; feature ID `001-shared-pixel-canvas`)
**Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: Amend the existing design to use TypeScript without React, Canvas 2D,
direct WebRTC and free Cloudflare STUN, with no application server, WebSockets or TURN.
Apply the accepted permission, rolling-limit and protocol-error clarifications. Every
incoming message must match a finite exact schema and carry a scoped message number;
repeated delivery must not repeat effects. The shell controls position only; bound local
controls may change position/color, and a remote participant may change neither.
Governing document: [constitution v3.0.0](../../.specify/memory/constitution.md).
The setup tool reports the feature identifier as BRANCH; no Git branch was created.

## Summary

Ship one small Chrome extension. Two people manually exchange complete connection
messages through any user-chosen method, then share a pixel
canvas directly over a WebRTC data channel. Cloudflare STUN discovers candidates;
it does not exchange messages, find the partner or relay data. FluffyVas has no hosted
application component, backend deployment, accounts, database service, paid fallback,
or third-party signaling integration.

Use TypeScript, native DOM/CSS and HTML Canvas 2D, without React or another UI framework.
Keep the offscreen RTC owner, worker routing/storage, isolated canvas frame, fixed edge
dragging, tab following and bounded confirmed-work protocol from the earlier design.
Remove the signaling application, WSS protocol, SQLite, server leases and server quotas.

```mermaid
flowchart LR
  A["A: trusted pairing popup"] -.->|"Copy complete offer"| M["User-chosen message exchange"]
  M -.->|"Paste offer; return reply"| B["B: trusted pairing popup"]
  M -.->|"Paste reply"| A
  P["A: offscreen WebRTC"] <-->|"DTLS: shared pixels"| Q["B: offscreen WebRTC"]
  P -.->|"Discovery metadata"| S["Free Cloudflare STUN"]
  Q -.->|"Discovery metadata"| S
```

No FluffyVas server forwards those messages. “Zero cost” means no application hosting or
connectivity bill; users still supply devices, internet and a method of exchanging codes.
Some NAT/firewall paths cannot connect without TURN; return an actionable bounded failure
instead of silently adding a relay. New negotiation after a complete path failure needs
another manual exchange. This command produces design artifacts, not application code.

## Technical Context

**Language/Version**: TypeScript 6.0.x, strict mode, ES2022. Node.js 26.x LTS is development
and test tooling only; the installed application runs entirely in the browser.

**Primary Dependencies**: Native Chrome MV3 APIs, WebRTC, Canvas 2D, IndexedDB and DOM/CSS;
`@noble/hashes` 2.4.0 supplies locally bundled SHA-256 for runtime replay comparison in
ordinary HTTP isolated worlds where SubtleCrypto is absent. Native Web Crypto remains
the peer/manual digest path; native WebRTC supplies transport identity and encryption.
esbuild and TypeScript provide build/type checks; Playwright provides browser tests. No React,
WebRTC wrapper, runtime server package, `ws`, SQLite or production Node process.
Pin exact tool patches in the implementation lockfile.

**Storage**: One extension-origin IndexedDB database for atomic certificate, membership,
canvas and expiry records plus bounded non-secret replay markers. Trusted
`chrome.storage.local` stores local preferences only; `chrome.storage.session` holds
disposable view leases. A separate fixed non-secret IndexedDB record holds at most eight
installation-wide admission timestamps for 60 seconds, independently of session cleanup. Peer/runtime
message-number windows are volatile and fenced by generation/channel identity; durable
operation watermarks protect pixel operations across recovery. No remote application store.

**Testing**: Node's test runner for protocol/state/validation; two native RTC peers for
contract checks; Playwright Chromium persistent profiles for extension/browser tests;
two physical computers on distinct networks for direct-path validation. Test-only local
page fixture servers are not application connection or fallback infrastructure.

**Target Platform**: Desktop Chrome, MV3, normal windows, minimum Chrome 133 and current
stable verified before release. Chrome 133 supplies the explicit
`permissions.addHostAccessRequest({tabId})` site-grant flow; it avoids requesting `tabs`
or `activeTab` just to discover an ungranted page's origin. No server platform or cloud
account is required.

**Project Type**: Single browser extension with shared internal protocol modules.

**Performance Goals**: 64 × 64 grid, 256 × 256 CSS drawing area; 100 changed pixels/second
per participant under the spec's network envelope; p95 remote visibility 500 ms, all
accepted changes within two seconds; usable tab return within one second once ready.

**Constraints**: Exactly two participating installations; only Cloudflare STUN at
`stun:stun.cloudflare.com:3478`; manual complete offer/reply exchange; no offline drawing;
5-second peer-proof expiry; 30-second automated work budgets; maximum 600-second
invitation/recovery retention; 16 KiB peer frames; bounded buffers; no audio/video capture.

**Scale/Scope**: One pending or established session per installation, one active local
view and one selected guest. No global capacity, service quotas, accounts, room discovery,
WebSockets, HTTP polling, TURN, server-based signaling, React, drawing history or chat.

## Constitution Check

*Pre-research and post-design checks originally used constitution v2.0.0. The review
gate below was synchronized to v3.0.0 on 2026-11-29. PASS assesses the written design;
actual implementation evidence is maintained in docs/evidence.*

| Principle | Design gate | Required evidence before release |
| --- | --- | --- |
| I. Reviewable networking | PASS | Separate RTC adapter, bounded validator/reducer and typed effects; inspect the entire peer-input path. |
| II. Truthful status | PASS | Local readiness/phase/proof checks drive fixed status copy; a peer cannot set arbitrary UI status. |
| III. Contain Every Connected Peer | PASS | Successfully paired malicious clients cannot reach page DOM, preferences, permissions, navigation, clipboard, arbitrary storage or network/browser APIs. |
| IV. Privacy | PASS | Disclose peer/STUN address visibility and copied-code metadata; no browsing-data collection or false remote-deletion claims. |
| V. Verifiable failure behavior | PASS | Connected-attacker, snapshot/commit tampering, floods, suspension and direct-path failure checks are specified. |
| English and review | PASS | English artifacts/UI; documented network/security review before merging or release, which may be performed by AI without human sign-off. |

Native encrypted WebRTC application traffic and STUN/ICE UDP discovery are directly
covered by v2.0.0; no informal exception remains. Pairing needs only the user-directed
exchange and the normal WebRTC transport handshake. No account, hosted authorization,
mandatory authenticated private channel or independent human-identity ceremony is required.
Native fingerprint checks and stored machine-key continuity remain protocol protections;
they never make received content trusted or prove who the person is. A substituted
exchange can connect a different peer, whose capabilities are still limited by the same
canvas/session boundary.

### Document Authority and Alignment Gate

The constitution defines mandatory constraints. The specification defines product
behavior. This plan and the contracts refine implementation without weakening either.
The schema documents define exact wire shapes; narrative contracts define the matching
protocol transitions. They must agree, and neither silently overrides a conflicting rule.
The security review records findings against its stated historical baseline, not a
second source of product requirements.

On a disagreement, record the affected requirement and reconcile the spec, plan, data
model, schemas and validation scenario before extracting affected tasks. Do not choose
whichever text is easiest to implement. An unresolved contradiction or missing required
schema is a planning gate failure and blocks affected task generation. Re-run the
constitution/design alignment check after the correction. Amend the constitution only
through its existing authorized governance process.

Pre-research gate: PASS for the retained architecture and user-directed amendments.
The earlier review's completeness findings are addressed explicitly below; this initial
scope check does not approve incomplete schemas or claim passing application tests.

## Project Structure

### Documentation (this feature)

```text
specs/001-shared-pixel-canvas/
├── spec.md
├── checklists/requirements.md
├── plan.md
├── research.md
├── data-model.md
├── contracts/
│   ├── manual-pairing.md
│   ├── peer-protocol.md
│   ├── peer-schemas.md
│   ├── extension-ui.md
│   └── runtime-schemas.md
└── quickstart.md
```

The old signaling-service contract is removed. Task generation remains a later phase;
no `tasks.md` is created here.

### Source Code (proposed, not created)

```text
extension/
└── manifest.json
src/
├── background/       # permissions, active-view routing, trusted storage broker
├── offscreen/        # singleton RTC owner, manual descriptions, session coordination
├── identity/         # atomic IndexedDB session/certificate store, pins, local expiry
├── protocol/         # validators, grid state, ordering, readiness and recovery
├── content/          # top-layer shell, edge dragging, secure child bootstrap
├── overlay/          # extension-origin iframe: canvas, palette and status
└── popup/            # consent, generate/copy/paste codes, Retry and Leave
scripts/              # bundle and test tooling only
tests/
├── unit/
├── contract/
├── integration/
├── e2e/
└── fixtures/
```

**Structure Decision**: One npm package and one `dist/extension` artifact. Keep protocol
modules within the extension project; a multi-application workspace is no longer needed.

## Phase 0 — Research Decisions

[research.md](research.md) resolves non-trickle exchange, user-chosen pairing, certificate
continuity, native ICE limits, local expiry, peer containment and zero-infrastructure boundaries. Native
browser certificate persistence avoids custom key rotation or application authentication
cryptography. The research update also resolves exact schemas, separate message/operation
numbering, bounded validation, local sender permissions and document precedence. These
are application design decisions; they add no new service or runtime dependency.

## Phase 1 — Runtime and Pairing Flow

1. Trusted popup creates an offer, gathers complete candidates with Cloudflare STUN and
   shows a separate Copy button. The user chooses how to send it; the recipient pastes it, accepts
   disclosure, generates a reply and sends that back. Owner imports one chosen reply.
   Reopening the popup reads its exact unexpired pending code through popup-only
   `pair.readCode`; it restores Copy/countdown without generating a new attempt, renewing
   retention, persisting popup fields or reading the clipboard. Terminal clearing still
   invalidates delayed code results throughout the worker/offscreen route.
2. Bind offer hash, challenge, IDs, role and peer fingerprint. Pin the selected guest
   locally; no automatic first-responder admission and no global invitation lookup.
3. Native DTLS proves possession of the selected connection key, not a human identity.
   Exchange application hello,
   matching blank state, persisted paired identity and fresh ready/heartbeat proof.
   Only then show the drawing and enable canvas/palette input.
4. The worker manages one active view across focused supported tabs. The singleton
   offscreen document owns the connection independently of any tab. Only the authorized
   extension-origin frame receives pixels; the page shell handles placement/bootstrap.
5. Pointer gestures become bounded proposals through the same fixed inviter sequencer
   and durable prepare/commit/ack protocol. Display pending work distinctly. Keep both
   different-pixel edits; same-pixel conflicts follow one session revision order.

### Exact Schemas and Repeat Handling

[Peer schemas](contracts/peer-schemas.md), [runtime schemas](contracts/runtime-schemas.md)
and the [manual bundle contract](contracts/manual-pairing.md) exhaustively define accepted
envelopes, required/nullable fields, ranges, sizes, sender roles and phases. Unknown types,
extra fields, implicit coercion and arbitrary maps are rejected. Validate bounded input
before constructing effects. No runtime validation framework or generic remote dispatcher
is required: small explicit validators are part of the strict TypeScript protocol modules.
TypeScript types alone do not validate received data.

Peer `messageNo` is per sender and authenticated connection generation. Runtime
`messageNo` is per sender and bound runtime channel. They are transport-delivery numbers,
not durable drawing operation counters or globally unique installation identifiers.
Validate exact schema/session/sender first, recognize bounded valid duplicates before
new-message phase transitions, then apply new effects once. Reused numbers with altered
retained content are invalid. A repeat cannot refresh readiness, extend retention or
launch another negotiation. Bounded high-water records prevent replay after older digest
entries are evicted; the contracts define the no-effect disposition of old repeats.

Reliable ordered WebRTC supplies transport retransmission; do not add general message
resend timers or ACK-of-ACK chains. Existing prepare/commit acknowledgments retain their
specific durability meaning. A replacement channel uses a fresh generation; original
actor operation counters/watermarks still prevent reapplying a drawing after recovery.
Runtime port loss invalidates its channel, lease and volatile number window. Rebind and
read authoritative state rather than blindly resubmitting an action with a new number.

All byte, nesting, property, collection, rate, cache and queue bounds have explicit
dispositions in the contracts. For text peer/manual input, check structural depth before
application JSON parsing with a bounded escape-aware scan; validate already-decoded
runtime objects with a bounded traversal before copying or constructing effects. Boundary tests
must use the exact permitted value and the first rejected value for every limit.

### Timers and Manual Waiting

Gather an offer or reply within 30 seconds or show an actionable failure. After exporting
an offer, owner waits for the reply; after exporting a reply, guest waits for owner import.
These human handoff states are capped by the remaining invitation/recovery lifetime,
not by a fake network timeout. Monitor native ICE failure/closure throughout and invalidate
unusable codes immediately; a ten-minute TTL does not guarantee SDP viability.

Owner's connect/authenticate/sync work has a 30-second budget after answer import.
Guest's gather produces the actionable Reply ready state within 30 seconds; its subsequent
application authentication/sync has a 30-second budget once the pinned channel opens.
No extra “Reply sent” ceremony is needed and no timer can pause native ICE.

Only fresh nonce responses renew peer proof, capped at five seconds from challenge issuance.
Check readiness before every input and after suspension; never trust stale queued timer
callbacks or channel-open state. Known loss, expired proof, storage error or unexplained
state divergence covers the canvas and locks immediately. No service lease is involved.

Local status includes SessionStatus.recoveryRole, derived from the retained local role for
correct manual recovery controls, and SessionStatus.proofExpiresInMs. Worker and child/popup derive its
deadline from their own correlated view.read issuance, subtracting elapsed time at each
hop. Unsolicited events cannot unlock or extend that deadline. This preserves the
challenge-issuance bound through IPC delay independently of the active-view lease.

### Recovery and Identity

A surviving native channel may recover quiescent state within 30 seconds only when its
completed handshake, original pins, sequence windows and confirmed-state continuity remain
intact, with no unresolved transaction at lock entry. Discard unsent gestures, then require
a matching unexpired response to a challenge issued during this recovery attempt before
unlocking. Keep the generation and increasing message numbers; do not repeat hello/sync/
applied/ready. A late pre-lock proof cannot unlock or renew retention.

An unresolved proposal/preparation/commit, lost sequence/provenance, a valid transaction
racing with the lock, native closure or automatic timeout requires closing the old channel
and explicit manual resume with a newer generation. This may be needed even on the same
reachable network path. Valid lock-boundary races apply no pixels and use ordinary recovery;
actual schema/role/limit violations keep their protocol-error policy. Do not create new
peer connections on an automatic loop: STUN cannot deliver their SDP. Offer manual resume
only within the existing ten-minute recovery deadline, with all drawing locked.

An incoming protocol/limit violation immediately closes RTC, leaves Connected and locks
drawing/palette with a fixed safe error and Retry/Leave. Keep the confirmed drawing only
until its existing recovery deadline, never ten extra minutes from the violation. Stop
automatic recovery; explicit Retry is required and a replacement connection still needs
manual resume with the original pinned keys. Valid duplicates are not violations. Local
outgoing backpressure pauses drawing and is not an incoming protocol violation.

Reuse each peer's original RTCCertificate from IndexedDB, pin the original fingerprints,
and exchange fresh complete resume offer/reply codes with increasing owner generation.
Verify possession through DTLS before installing state or advancing the guest's accepted
generation. Missing certificate/state, identity mismatch, expiry or clock rollback fails
closed and requires fresh pairing. An initial pending exchange destroyed before first
readiness cannot resume as an established session.

Keep the existing bounded durable commit protocol. A lost final commit acknowledgment
must not erase a valid commit. On a replacement generation, compare committed/prepared
states, reconcile at most one revision of lag, persist and exchange new applied/ready
proofs before unlocking. The surviving-channel fast path instead preserves its completed
synchronization as defined above; a heartbeat alone cannot replace lost state evidence.
A normal healthy in-flight commit is expected lag, not itself a reason to disconnect.

### Executable MVP Boundaries

The current-page MVP must work from a clean installation. T027 owns its first-site
grant/removal flow and current-page lease renewal/revocation; T028 exposes site access in
the popup before mounting. T056 extends that existing lease authority across focused tabs.
T038 owns the single
validated preferences.commit handler used by palette selection, backed by T014 storage.
T057 extends the existing permission modules for focused-tab changes and T065 wires local
movement into that existing preference handler. Neither later P2 task is a prerequisite
for initial permission consent or choosing a drawing color in T001–T051. No new command
alias, duplicated permission requester or competing preference-write handler is introduced.

### Security: Contain a Malicious Connected Peer

Every paired participant remains untrusted. Received bytes follow one path:

`RTC bytes → size/rate/structure bounds → exact schema + session/role validation → number/dedup check → new-message phase validation → pure reducer → typed effects`

The only effects are validated pixel deltas, fixed session-status transitions and bounded
current-session persistence/cleanup. The renderer receives `CanvasSnapshot`/`CanvasDiff` and locally derived
`SessionStatus`, never a raw peer object. Persistence receives locally constructed records
under the current session's locally selected key. Recompute candidate grids, hashes and
watermarks from validated bounded changes. Snapshots are accepted only in an expected
synchronization phase and cannot override commit authority.

The RTC dispatcher and extension runtime dispatcher have separate allowlists. Never use
peer `type`, actor IDs, field names or strings to construct runtime messages, DOM selectors,
HTML, browser calls, navigation, clipboard access, storage keys or network requests. Keep
local placement/color/permission handling outside the peer reducer. Successful pairing,
transport encryption or an offscreen sender identity does not bypass these checks.

Keep one canonical local preference write, `preferences.commit`. The registered shell
may write normalized position only; bound popup/overlay local controls may write position
and selected color. The coordinator reserves actor counters for validated local draw
intents; a view cannot invent another actor or reset a durable counter. Neither an RTC
message nor an offscreen-originated preference request can impersonate a local event.

A malicious peer may paint any valid pixels, withhold responses, end the session or lie
about its own persistence. Hash/ACK exchange cannot guarantee honest remote storage or
Byzantine convergence. Convergence and remote durability goals apply to conforming peers;
containment and bounded rejection apply even to an adversary. In recovery, only the fixed
owner's durable commit can advance a lagging guest. A guest's claimed higher revision
cannot promote the owner's prepared transaction; remain locked on impossible state.

### Storage and Leaving

Users choose their code-exchange method. Explain that codes contain address/ICE metadata
and that substituted details can connect a different person. Do not require verified
identity or gate the UI on channel confidentiality. Keep code input/output in trusted
extension controls and out of page DOM, logs and URLs.

Persist one session certificate via native IndexedDB structured cloning, never JSON or
runtime message export. Store it with TTL membership and canvas snapshots in one IndexedDB
transactional store; validate the complete record before UI hydration. The offscreen
owner accesses certificates;
the worker brokers preference storage and coordinates cleanup. Certificate/session
retention renews in the same IndexedDB transaction after established mutual contact.
No independently expiring certificate record may delete identity during a healthy session.

Leave attempts a peer notification, closes RTC and purges local canvas/certificate/session
material immediately. Keep only non-secret local replay IDs for at most 600 seconds
(maximum 128 markers); they cannot recover a drawing or authenticate a peer. A notified
peer clears within five seconds; an unreachable one locks when heartbeat proof expires and purges on its own deadline/next activation. There
is no remote revocation endpoint, cleanup query or promise of immediate distributed deletion.
User-copied codes in another conversation are outside extension deletion control.

Retain the gated extension-origin frame, single-use child bootstrap and active-view lease.
Do not expose canvas/identity storage through page messages. No server-origin host grant,
clipboard polling, camera, microphone or broad browsing-history permission is needed.
Required permissions are `offscreen`, `storage`, `scripting` plus explained optional site
grants for overlay injection. Bundle code locally; deny application fetch/WebSocket traffic
through code policy/CSP and explicitly test that WebRTC remains functional.

Denied/revoked site access removes that site's overlay and immediately revokes its editing
lease without disconnecting RTC or deleting confirmed work. The popup shows missing site
access separately from peer status and keeps Leave and applicable recovery/pairing controls.
An explicit popup action may request the current site's grant through Chrome's native
host-access request; no background retries or automatic repeat prompts are allowed. A grant
restores only a currently focused supported view after fresh state, lease and readiness.
No caller or peer supplies a URL or host pattern to a privileged permission command.

Admission uses separate installation-wide rolling 60-second windows: three admitted code
generation starts (including failed work), five imports determined invalid. Age exactly
60 seconds expires an event. Blocked attempts do not consume/extend the window; show the
wait until its oldest counted event expires. Popup closure, tab changes and Leave do not
reset counters, and a wait never disconnects a healthy pair. The data model defines the
bounded non-secret timestamp state, preserved unexpired windows across restart and clock
discontinuity handling.

## Validation and Delivery Sequence

1. Implement typed local state, a separate bounded peer validator/reducer and the grid/commit
   protocol; test role/phase violations, forged snapshots/ACKs, bounded buffers, replay,
   ack loss, local deadlines and deletion.
2. Prove RTCCertificate IndexedDB round-trip and stable fingerprint reuse on supported
   Chrome; failed persistence requires explicit fresh-pairing UX, never identity rotation.
3. Implement complete manual offer/reply exchange, exact local one-answer admission,
   peer authentication, readiness and manual resume. Validate two peers before UI integration.
4. Add trusted popup, isolated canvas, palette, drag shell and tab/view authority. Inject
   hostile messages after successful pairing and verify zero effects outside canvas/session
   state, unchanged local preferences and no arbitrary privileged operations.
5. Follow [quickstart.md](quickstart.md), measure SC-001–SC-012, and verify no backend,
   WebSocket, HTTP signaling, TURN/relay candidate, runtime React or server dependency exists.

### Design Finding Closure Before Task Breakdown

| Review finding | Required aligned design evidence |
| --- | --- |
| G01: missing exact schemas | Finite per-type peer/runtime schemas, manual bundle union and complete local view shapes; every sender/phase/correlation is checked. |
| G02: readiness reference event | FR-019/SC-007, this plan and peer heartbeats all expire proof from challenge issuance, including the late-response boundary. |
| G03: local cooldown semantics | FR-031, manual admission and local timestamp records agree on rolling windows, counts and no popup reset. |
| G04: structural bounds / incoming disposition | Schema bounds, preparse limits, bounded number windows and immediate incoming-violation disconnect agree; outgoing backpressure remains separate. |
| G05: declined/revoked site access | FR-016/FR-030, runtime authorization, site-status output and quickstart preserve the session while revoking the view. |
| G06: document authority | The alignment gate above blocks affected task extraction until all documents agree. |
| G07: local preference commands | Only preferences.commit writes preferences; explicit shell/controls key restrictions exclude all peer/offscreen writes. |

Confirm each row against its referenced artifact before reporting post-design PASS.
The custom security checklist remains reviewer-owned; no marker is automatically approved.

## Complexity Tracking

No constitution violations or exceptions are required. Manual signaling, the offscreen
owner, isolated frame, persistent per-session certificate and bounded commit protocol
remain justified by the existing tab-continuity, page-isolation and recovery requirements.
No account or human-identity subsystem is introduced.

Post-design result: PASS against constitution v2.0.0 with no unresolved clarification.
This is a design review result; malicious-peer and functional checks remain release work.
