# Quickstart and Validation: No Hosted Application Infrastructure

## Current Status and Prerequisites

This repository contains a specification and design, not an implemented extension.
The build/test commands below are the implementation's required interface and are not
claimed to run yet. `$speckit-tasks` and implementation must supply them first.

You need Node.js 26.x LTS/npm for development, desktop Chrome for manual validation,
and two computers with a potentially reachable direct network path. Users need an
existing private authenticated conversation to exchange complete offer/reply messages.
No cloud account, application server, certificate for a hosted endpoint, billing account,
TURN allocation, WebSocket service or signaling deployment is required.

Cloudflare STUN UDP port 3478 and direct peer traffic must be reachable. Restrictive
NAT/firewall paths may correctly fail; do not introduce a relay to make the test pass.
Use synthetic drawings/codes in tests and never commit identities, browser profiles or SDP.

Contracts: [manual pairing](contracts/manual-pairing.md),
[peer data/recovery](contracts/peer-protocol.md),
[extension/UI](contracts/extension-ui.md), [data model](data-model.md).

## Build and Test (after implementation)

Run from repository root:

```sh
npm ci
npm run typecheck
npm run build
npm run test:unit
npx playwright install chromium
npm run test:contract
npm run test:e2e
```

| Script | Required outcome |
| --- | --- |
| `build` | One locally bundled `dist/extension`, no backend output, remote scripts, React or runtime signaling dependencies. |
| `typecheck` | Strict TypeScript checks across extension, shared internal protocol and tests. |
| `test:unit` | Grid/state/expiry/validation and bounded durable-commit tests with fault adapters. |
| `test:contract` | Two native RTC peers exercising complete descriptions, replay/admission, pinned identity, IndexedDB persistence and recovery. |
| `test:e2e` | Separate persistent Chromium profiles, real extension contexts, canvas/tab/gesture and hostile-page fixtures. |

Use Playwright's bundled Chromium for automated extension loading, then load the unpacked
`dist/extension` manually through each stable Chrome extensions page for release validation.
Any temporary page fixture server or Playwright control transport is development tooling
only; the installed extension must work without it. No `dev:signaling`, service database,
TLS secret, application endpoint configuration or server-start step exists.

## Two-Computer Pairing Walkthrough

1. Open both extensions' trusted popups. Confirm no editable canvas exists while alone.
2. On A, select Create connection message. Within 30 seconds receive either a complete
   copyable offer or a specific failure. Click Copy only after it is ready.
3. Send the complete offer through your existing private authenticated conversation.
   It contains address/ICE metadata; never post it publicly or convert it into a URL.
4. On B, paste the offer and accept the sharing/retention disclosure. Generate the complete
   reply; B stays locked with “Waiting for your partner to import the reply.”
5. Send B's reply privately back to A. On A, explicitly paste the matching reply. A must
   reject wrong-offer, expired, changed-identity or already-selected replies.
6. Within the active connection budget, both authenticate pinned peers, synchronize,
   show Connected and unlock the same blank canvas. Neither STUN success nor an exported
   code is itself sufficient to enable drawing.
7. If a pending native connection fails during human handoff, verify that its code is
   invalidated and the popup offers fresh pairing instead of an endless loading indicator.

The ten-minute invitation lifetime is a maximum, not a guarantee that SDP remains usable.
Waiting for a person is separate from offer/reply gathering and actual connection work.
Do not require an extra “Reply sent” button or claim that native ICE timers can be paused.

## Acceptance Validation

| Coverage | Actions and expected result |
| --- | --- |
| SC-001, SC-002 | Ten first-time pairs perform both handoffs with in-extension guidance. No partner, incomplete exchange, synchronization, expired proof or ended session must admit drawing. |
| SC-003, SC-004 | Exercise each color, continuous/fast/diagonal strokes and simultaneous same/different cells. Under at most 100 ms RTT, no induced loss and 100 cells/second/participant, measure p95 500 ms and all accepted changes within two seconds; final grids converge. |
| SC-005 | Switch/reload/navigate 30 supported tabs, including multiple windows. Preserve session, drawing and local preferences with one current view; unsupported pages use popup controls. |
| SC-006 | Drag all four edges, release outside, scroll both axes, zoom, resize and test transformed-root fixtures. No painting from dragging/color selection, at most one displayed pixel drift while scrolling, compact controls remain reachable. |
| SC-007 | Interrupt the path or stop peer responses. Lock within five seconds of the last valid challenge proof. Automated stages finish or offer next action within 30 seconds; human waiting is explicitly separate. |
| SC-008 | Across 20 interruptions, test unchanged-path automatic recovery and manual resume with new candidates; retain confirmed work and original peer identity before unlocking. |
| SC-009 | Reject extra answers, self-pairing, wrong offer hashes/challenges, stale generations, malformed/oversized input, changed fingerprints and unauthenticated page-created frames without content leakage. |
| SC-010 | Leave/expire/restart and inspect local JSON plus IndexedDB. Clear at documented deadlines and before hydration; no old code recreates ended membership. Inspect production bundle/runtime for absence of application backend/WebSocket/HTTP signaling/relay traffic and React runtime. |
| SC-011, SC-012 | Ten usability participants identify connected/waiting/recovery states and next actions. Keyboard-accessible named non-drawing controls, visible focus and text status do not rely on color alone. |

## Manual Resume and Lifecycle Checks

- Keep both original sessions and certificates intact. Disconnect long enough that new
  negotiation is required, then use A's Create recovery offer, B's recovery reply and A's
  reply import. Stay within the remaining ten-minute window. Verify unchanged peer
  fingerprints, increasing owner generation, matching restored snapshots and no solo drawing.
- Persist each `RTCCertificate` in origin-private IndexedDB, read it back, create a new peer
  connection with it and verify identical fingerprint/private-key usability. Repeat after
  browser restart. If unsupported/missing/expired, fail closed with explicit fresh pairing;
  never silently accept a new identity. This is a release-blocking browser capability check.
- Attempt resume with a forged high generation but no peer private key: do not advance
  the guest's persistent generation watermark or release canvas content.
- Keep a healthy session active beyond ten minutes; atomically renewed retention must
  preserve its certificate. In a separate session ended before its initial offer expires,
  reimport that offer: the non-secret replay marker must reject it. Verify marker expiry/capacity.
- Cancel or select an invitation on A, then produce a second reply elsewhere. A must reject
  it; the remote installation must not claim it queried a global registry.
- Leave while reachable and verify immediate local cleanup plus peer cleanup within five
  seconds of notification. Leave while unreachable: local data/certificate vanish, partner
  locks on proof expiry and purges on its own deadline. No remote-deletion claim is shown.
- Check copies in the external conversation/clipboard are disclosed as outside app deletion
  control; extension logs, telemetry and app-managed backups contain no code or session data.

## Mandatory Failure and Security Cases

- Drop `commit_ack` after both persisted COMMIT: recovery preserves the revision. Cut after
  PREPARE only: retain any discovered COMMIT, otherwise discard prepared-only work with notice.
- Terminate the worker while offscreen RTC is live: rebind routing without extra participants.
  Terminate offscreen/browser after establishment: manual resume must reuse the paired identity.
  Destroy initial pending state before establishment: require a fresh invitation.
- Suspend timers for more than five seconds, then try to edit before delayed callbacks:
  recheck proof and deny stale input. Replay old pongs/codes, move the clock backward, or
  corrupt one storage record: never extend authority or silently rotate identity.
- Fill bounded buffers or fail persistence: show pending/overload/error, never claim delivery
  or replay unsent offline strokes. Reject hidden page command bridges and unauthorized
  reads of canvas arrays, pairing codes, certificate records or arbitrary storage keys.
- Make Cloudflare STUN unreachable and separately use a network blocking direct RTC:
  show bounded failure; verify there is no TURN, fallback endpoint, room lookup, polling
  or WebSocket created by application code. STUN is the only third-party discovery endpoint.

Use deterministic adapter faults for exact protocol cuts and real OS/router controls for
UDP/network tests: browser HTTP mocking does not simulate WebRTC loss. Repeat at least one
real 600-second expiry and a two-computer test on different networks before release.

## Evidence and Limits

Record build/Chrome versions, synthetic workload, pass/fail per SC, timing percentiles,
final grid equality, certificate fingerprint continuity, local deletion observations and
safe error codes. Do not include real drawings, connection codes, SDP, IP addresses or
browsing data in committed evidence. A same-machine pass does not prove all NAT paths work.

Release review must verify TypeScript without React, native Canvas 2D/WebRTC, the single
Cloudflare STUN endpoint, no application hosting/deployment, private-exchange trust,
local lifetime assumptions and the narrow STUN/ICE metadata encryption exception.
