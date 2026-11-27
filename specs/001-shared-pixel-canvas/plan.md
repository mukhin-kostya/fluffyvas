# Implementation Plan: Direct Shared Pixel Canvas

**Branch**: `main` (actual Git branch; feature ID `001-shared-pixel-canvas`)
**Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: Amend the existing design to use TypeScript without React, Canvas 2D,
direct WebRTC and free Cloudflare STUN, with no application server, WebSockets or TURN.
Governing document: [constitution v2.0.0](../../.specify/memory/constitution.md).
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
esbuild and TypeScript for build/type checks; Playwright for browser tests. No React,
WebRTC wrapper, runtime server package, `ws`, SQLite or production Node process.
Pin exact tool patches in the implementation lockfile.

**Storage**: One extension-origin IndexedDB database for atomic certificate, membership,
canvas and expiry records plus bounded non-secret replay markers. Trusted
`chrome.storage.local` stores local preferences only; `chrome.storage.session` holds
disposable view leases. No remote application store.

**Testing**: Node's test runner for protocol/state/validation; two native RTC peers for
contract checks; Playwright Chromium persistent profiles for extension/browser tests;
two physical computers on distinct networks for direct-path validation. Test-only local
page fixture servers are not application connection or fallback infrastructure.

**Target Platform**: Desktop Chrome, MV3, normal windows, minimum Chrome 129 and current
stable verified before release. No server platform or cloud account is required.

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

*Pre-research and post-design review use constitution v2.0.0. PASS below assesses the
written design; application behavior and security tests have not yet been implemented.*

| Principle | Design gate | Required evidence before release |
| --- | --- | --- |
| I. Reviewable networking | PASS | Separate RTC adapter, bounded validator/reducer and typed effects; inspect the entire peer-input path. |
| II. Truthful status | PASS | Local readiness/phase/proof checks drive fixed status copy; a peer cannot set arbitrary UI status. |
| III. Contain Every Connected Peer | PASS | Successfully paired malicious clients cannot reach page DOM, preferences, permissions, navigation, clipboard, arbitrary storage or network/browser APIs. |
| IV. Privacy | PASS | Disclose peer/STUN address visibility and copied-code metadata; no browsing-data collection or false remote-deletion claims. |
| V. Verifiable failure behavior | PASS | Connected-attacker, snapshot/commit tampering, floods, suspension and direct-path failure checks are specified. |
| English and review | PASS | English artifacts/UI; human review before merging or release. |

Native encrypted WebRTC application traffic and STUN/ICE UDP discovery are directly
covered by v2.0.0; no informal exception remains. Pairing needs only the user-directed
exchange and the normal WebRTC transport handshake. No account, hosted authorization,
mandatory authenticated private channel or independent human-identity ceremony is required.
Native fingerprint checks and stored machine-key continuity remain protocol protections;
they never make received content trusted or prove who the person is. A substituted
exchange can connect a different peer, whose capabilities are still limited by the same
canvas/session boundary.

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
│   └── extension-ui.md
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
cryptography. No unknown provider, backend endpoint or hosting choice remains.

## Phase 1 — Runtime and Pairing Flow

1. Trusted popup creates an offer, gathers complete candidates with Cloudflare STUN and
   shows a separate Copy button. The user chooses how to send it; the recipient pastes it, accepts
   disclosure, generates a reply and sends that back. Owner imports one chosen reply.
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

### Recovery and Identity

One live peer connection may recover on unchanged candidates within 30 seconds. Do not
create new peer connections on a 0/2/6-second automatic loop: STUN cannot deliver the new
SDP to the other person. When replacement is needed, offer manual resume for up to ten
minutes from last established mutual contact, while all drawing remains locked.

Reuse each peer's original RTCCertificate from IndexedDB, pin the original fingerprints,
and exchange fresh complete resume offer/reply codes with increasing owner generation.
Verify possession through DTLS before installing state or advancing the guest's accepted
generation. Missing certificate/state, identity mismatch, expiry or clock rollback fails
closed and requires fresh pairing. An initial pending exchange destroyed before first
readiness cannot resume as an established session.

Keep the existing bounded durable commit protocol. A lost final commit acknowledgment
must not erase a valid commit. Compare committed/prepared states, reconcile at most one
revision of lag, persist and exchange applied proofs before unlocking. A normal in-flight
commit is expected lag, not a reason to repeatedly disconnect healthy peers.

### Security: Contain a Malicious Connected Peer

Every paired participant remains untrusted. Received bytes follow one path:

`RTC bytes → size/rate bounds → exact schema + role/phase validation → pure reducer → typed effects`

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

## Complexity Tracking

No constitution violations or exceptions are required. Manual signaling, the offscreen
owner, isolated frame, persistent per-session certificate and bounded commit protocol
remain justified by the existing tab-continuity, page-isolation and recovery requirements.
No account or human-identity subsystem is introduced.

Post-design result: PASS against constitution v2.0.0 with no unresolved clarification.
This is a design review result; malicious-peer and functional checks remain release work.
