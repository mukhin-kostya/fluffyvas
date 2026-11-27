# Implementation Plan: Shared Pixel Canvas

**Branch**: `main` (actual Git branch; feature ID: `001-shared-pixel-canvas`)
**Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: `specs/001-shared-pixel-canvas/spec.md`; user-directed WebRTC,
free Cloudflare STUN, and HTML canvas. The setup tool's `BRANCH` value is the feature
identifier; it did not create or switch a Git branch.

## Summary

Build a two-person Chrome extension that places a movable pixel canvas on granted
web pages. The canvas follows the focused tab, stays fixed during scrolling, and only
accepts input while both authorized participants are reachable and synchronized.

Use native WebRTC data channels for pixels and `stun:stun.cloudflare.com:3478` for
address discovery. A small HTTPS/WSS service handles invitations, SDP/ICE exchange,
and authorization; it never receives the drawing. An offscreen document owns RTC,
a service worker owns privileged extension coordination, and an extension-origin
iframe renders the 2D canvas. No TURN relay or server-rendered canvas is included.

```mermaid
flowchart LR
  A["Computer A: isolated canvas frame"] <--> B["A: worker + offscreen RTC"]
  B <-->|"DTLS data channel: pixels"| C["B: offscreen RTC + worker"]
  C <--> D["Computer B: isolated canvas frame"]
  B <-->|"WSS: admission and signaling"| S["Signaling service: no canvas"]
  C <-->|"WSS: admission and signaling"| S
  B -.->|"Discovery metadata"| T["Cloudflare STUN"]
  C -.->|"Discovery metadata"| T
```

STUN-only connectivity is best effort: unsupported NAT/firewall paths produce a bounded,
clear error. Service availability is also required for fresh authorization even when
the peer data channel remains open. No implementation or deployment is performed by this plan.

## Technical Context

**Language/Version**: TypeScript 6.0.x, strict mode, ES2022; Node.js 26.x LTS for service/tooling.

**Primary Dependencies**: Native Chrome MV3 APIs, WebRTC, Canvas 2D, Web Crypto;
`ws` for server WebSockets; esbuild for bundling; npm workspaces. Framework-free UI.
Exact package patches will be pinned in the first implementation lockfile.

**Storage**: Trusted-context `chrome.storage.local` for TTL-limited recovery state and
local preferences; `chrome.storage.session` for disposable routing leases; SQLite
through `node:sqlite` for TTL-limited invitation/membership/capability-digest records.
No server-side canvas, raw capability database, drawing history, or session-data backups.

**Testing**: Node test runner for state/protocol/validation; real WebSocket contract tests;
Playwright Chromium persistent profiles for extension integration; stable Chrome on two
physical computers and distinct networks for release validation. Transport adapters permit
deterministic loss, reordering, backpressure, deadline, and final-ack fault injection.

**Target Platform**: Current desktop Chrome, Manifest V3, normal browsing windows;
minimum manifest version Chrome 129. Test both minimum supported and current stable
before release. Service: single Node process with TLS and a writable local SQLite volume.

**Project Type**: Browser extension plus a signaling/authorization service and shared protocol.

**Performance Goals**: 64-by-64 pixels; 256-by-256 drawing area; 100 changed pixels/second
per participant at the spec's network envelope; p95 partner visibility within 500 ms,
all accepted changes within two seconds; supported-tab return within one second once ready.

**Constraints**: Two installations per session; no offline editing; readiness expires
within five seconds; 30-second attempts; ten-minute invite/recovery TTL; 16 KiB peer
messages; bounded queues; no camera/microphone; no mandatory paid connectivity provider.
The signaling host is a separately operated dependency; its hosting is not supplied by STUN.

**Scale/Scope**: Initial single-process capacity target: 100 concurrent sessions,
200 authenticated sockets, and 1,000 pending invitations, with explicit capacity errors.
No horizontal scaling, accounts, public rooms, TURN, drawing export, or chat in v1.

## Constitution Check

*Pre-research review and post-design review are complete. No unjustified violations remain.*

| Principle | Pre-research gate | Post-design evidence |
| --- | --- | --- |
| I. Reviewable networking | PASS: native APIs and separate layers | Signaling, RTC, ordering, persistence, and rendering have separate owners and explicit contracts. |
| II. Truthful connection status | PASS: readiness is an application condition | Fresh peer proof, service lease, matching revision/hash, and active-view lease are all required; pending is distinct from delivered. |
| III. Security by default | PASS with explicit user-directed STUN exception below | TLS signaling, DTLS canvas data, authenticated admission, validated message bounds, isolated UI, and least permissions. |
| IV. Privacy | PASS: drawing stays peer-to-peer | No browsing data transmission; credential display only in popup; TTL deletion and no session-data backups. |
| V. Failure verification | PASS: risk-based acceptance coverage | Ack-loss, suspension, revocation, service restart, hostile pages, and real-network tests are included. |
| English and human review | PASS | Artifacts and interface copy are English; network/security review precedes merging or release. |

**Explicit directive exception**: The constitution's blanket requirement for encrypted
external connections conflicts with ordinary STUN/UDP. The user's later explicit choice
of free Cloudflare STUN takes precedence only for STUN/ICE discovery and connectivity
metadata. This is recorded openly here, not treated as encrypted traffic. Application
credentials, signaling, pixels, and snapshots remain on protected transports. The
constitution file is not rewritten by this workflow; future checks must carry this
same narrowly scoped user-directed exception rather than silently broaden it.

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
│   ├── signaling.md
│   ├── peer-protocol.md
│   └── extension-ui.md
└── quickstart.md
```

`tasks.md` belongs to the later `$speckit-tasks` phase and is not generated here.

### Source Code (repository root; proposed, not yet created)

```text
apps/
├── extension/
│   ├── manifest.json
│   └── src/
│       ├── background/       # permissions, storage, active-tab and runtime broker
│       ├── offscreen/        # signaling client, RTC owner, session coordinator
│       ├── content/          # top-layer shell, edge dragging, secure mount bootstrap
│       ├── overlay/          # extension-origin iframe, canvas, palette, status
│       └── popup/            # trusted pairing, consent, status, recovery controls
└── signaling/
    └── src/                  # TLS/WSS endpoint, admission, leases, SQLite TTL store
packages/
└── protocol/src/             # validators, state reducer, limits, grid/order primitives
scripts/                      # build and local validation helpers
tests/
├── unit/
├── contract/
├── integration/
├── e2e/
└── fixtures/                 # supported, transformed, hostile, and restricted-page cases
```

**Structure Decision**: One npm workspace repository with two deployable artifacts and
one shared protocol package. No generic service framework or independent persistence layer
beyond the feature-specific store. Build output goes to `dist/extension` and `dist/signaling`.

## Phase 0 — Research Decisions

[research.md](research.md) records primary-source verification, alternatives, and trust
limits. All technical unknowns have decisions: signaling is WSS, data is WebRTC, STUN
is Cloudflare UDP, RTC ownership is offscreen, rendering is Canvas 2D, ordering uses a
fixed inviter sequencer, and recovery uses durable committed snapshots.

## Phase 1 — Architecture and Data Flow

### Runtime ownership

1. The popup obtains consent, requests optional site access, and creates or accepts a
   private invitation. It is the only UI that displays or accepts pairing credentials.
2. The worker creates one offscreen document with `WEB_RTC` reason and brokers trusted
   persistence. Offscreen and worker initialization are idempotent and recreate routing
   after worker suspension; neither assumes an open port makes the worker immortal.
3. The offscreen coordinator authenticates to the configured WSS service, receives its
   fixed participant slot and peer fingerprints, exchanges offer/answer and ICE, and opens
   exactly one reliable ordered data channel. No media tracks or capture APIs are used.
4. The peer handshake verifies session, participant slots, generation, version, and the
   pinned fingerprints. Both restore the same durable canvas and exchange ready proof.
5. The worker tracks focused window/top-frame document and issues one active-view lease.
   The shell mounts its authorized child frame; the child receives pixels directly through
   validated extension runtime messages, never through the host page or content shell.
6. A gesture maps to grid cells, then validated intents pass through the active-view
   lease to the coordinator. Batches are ordered, durably committed on both peers, and
   reflected in the frame with explicit pending/confirmed presentation.

### Session and transport lifecycle

Use an explicit reducer for Not connected, Waiting for partner, Connecting,
Synchronizing, Connected, Reconnecting, and Error. Only Connected accepts new painting.
Every input rechecks session generation, view lease, peer nonce proof, service lease,
and synchronization. Timer callbacks alone cannot authorize a delayed or resumed view.

Exchange fresh heartbeat challenges every second; only matching pong responses renew
reachability, and no proof remains valid beyond five seconds from challenge issuance.
Keep authorization fresh through nonce-bound service leases, also capped at five seconds
from the local challenge issuance so delayed replies cannot prolong access. An RTC
failure, stale proof, stale service lease, revoked capability, storage error, or protocol
inconsistency locks immediately when detected. Hide pixels behind the locked explanation.

One AbortController/generation owns each connection attempt. Initial/recovery negotiation
starts at most three times, at offsets 0, 2, and 6 seconds, within a single 30-second
budget; close old peer connections before replacement. WSS reconnect backoff uses the
same budget and a 1/2/4-second capped delay, not nested independent retry loops. Manual
Retry aborts any remaining attempt. Terminal access errors require fresh pairing.

Persist recovery expiry from last authenticated mutual contact; never extend it merely
because a local timer fired or a socket reopened. Service time bounds persisted expiry;
monotonic elapsed time bounds live leases. Expired data is purged before UI hydration.
A service restart uses the TTL SQLite records to reauthorize participants, but requires
fresh peer handshake and readiness. Missing/corrupt metadata fails closed.

### Consistency and persistence

The inviter is the permanent sequencer. No leader election or drawing while the inviter
is unavailable. One commit batch is in flight; each actor has one outstanding proposal.
A batch contains at most 128 validated pixel changes. Prepare, commit, and acknowledgment
include the revision/hash and per-actor watermarks. Persist state before acknowledging it.

The follower confirms after persisting a received durable commit; the sequencer confirms
after the follower's commit acknowledgment. A lost final acknowledgment does not undo a
commit. Reconciliation preserves the highest valid committed revision in the existing
session history, discards only prepared/unsubmitted work, and requires both applied proofs
before unlocking. During normal drawing, one expected in-flight revision does not itself
invalidate Connected; pending presentation distinguishes its confirmation state. Equal
revision/different hash outside that known transaction remains a protocol/storage error.

### Page security and placement

Keep the canvas inside the extension-origin iframe and the non-modal top-layer shell
outside it. The shell sees placement and lease bootstrap only, not session tokens or
pixel arrays. Bind each redeemed mount capability to actual runtime sender identity;
reject page-created frames, stale documents, wrong frame/tab IDs, and reused capabilities.
No general page-to-extension command bridge or remote script loading is permitted.

Use script-only CSP, locally bundled assets, narrowly exposed frame resources, and exact
origin checks. Reject objects with unknown fields, invalid bounds, unsupported versions,
or mismatched generations before side effects. A page can remove or cover the overlay;
the popup remains the authoritative pairing and status surface. Drag handles cannot be
used to paint; pointer cancellation/focus loss ends gestures. Clamp placement on resize,
zoom, and tab restoration, with compact mode for small viewports.

### Privacy and operational rules

The service stores capability digests, not raw bearer secrets. SQLite uses secure deletion,
no session-table backups, bounded journals, and a deletion sweep at least every second;
expiry is also enforced synchronously on every request and before startup serves traffic.
Transient SDP/ICE buffers expire after 30 seconds or when an attempt closes. Disable request
body, WebSocket payload, SDP, IP-address access logging, and secret-bearing crash dumps;
allow only non-identifying aggregate counters and fixed error codes.

An explicit Leave clears local content immediately, revokes service membership, deletes
invitation/session records, and notifies the peer over both paths when possible. While
offline, store only a local pending-revocation marker until the old recovery expiry; do
not retain the drawing or credentials. The peer locks when its five-second proof expires;
without renewed mutual contact, server access expires within ten minutes. Offline remote
revocation cannot be instantaneous; no design or UI should claim otherwise.

## Validation and Delivery Sequence

1. Define shared validators/state machine and exercise admission, leases, bounds, and
   commit recovery independently of browser networking.
2. Add the signaling service and transactional single-use admission; verify restart,
   revocation, TTL deletion, rate/capacity limits, and no content retention.
3. Add offscreen RTC ownership, service leases, handshake, commit persistence, and recovery;
   validate the two-peer path before attaching UI.
4. Add trusted popup and gated iframe mounting, canvas, palette, placement, and tab leases.
5. Run the contract/integration/browser checks and two-machine validation in
   [quickstart.md](quickstart.md). Report measured results against SC-001–SC-012;
   documentation completion is not evidence that the product already passes.

## Complexity Tracking

| Violation or added component | Why needed | Simpler alternative rejected because |
| --- | --- | --- |
| Narrow encrypted-external-transport exception | Explicit user selection of Cloudflare STUN/UDP; metadata only | Calling UDP encrypted is incorrect; substituting another transport ignores the instruction. |
| Signaling/authorization service | Two-slot invitations, SDP/ICE exchange, revocation and fresh leases | STUN supplies none of these; manual copying loses the required lifecycle. |
| Offscreen owner plus isolated frame | RTC must outlive tabs; page must not read pixels or credentials | A tab-owned peer or page-owned canvas violates continuity or privacy. |
| Bounded durable commit handshake | Retain confirmed work across lost acknowledgments and restart | Transport ordering alone does not establish application persistence. |

Post-design gate result: PASS with the single explicitly user-directed metadata exception
above. No unresolved technical clarification or additional constitutional exception remains.
