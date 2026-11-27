# Quickstart and Validation Guide

## Current Status

This repository currently contains planning artifacts, not an implemented extension or
service. The commands below define the implementation's required build/run contract;
they are not claimed to run yet. `$speckit-tasks` and implementation must provide the
workspace, scripts, fixtures, and tests before following this guide. Planning validation
checks document consistency only, not feature correctness.

## Prerequisites

- Node.js 26.x LTS and npm; desktop stable Chrome for manual validation.
- Two computers or two isolated persistent Chromium profiles for local checks; two real
  network paths for internet validation. Use Playwright's bundled Chromium for automated
  extension loading; manually load unpacked builds in Chrome for release checks.
- Certificate-valid HTTPS/WSS signaling reachable by both installations. For local runs,
  provide locally trusted certificate/key files; install trust on each test machine.
  Never disable certificate validation or use a credential-bearing URL.
- Access to Cloudflare STUN UDP port 3478 and direct peer connectivity. A network that
  blocks direct RTC may correctly fail; TURN is intentionally not configured.

See [data model](data-model.md), [signaling contract](contracts/signaling.md),
[peer protocol](contracts/peer-protocol.md), and [extension UI](contracts/extension-ui.md)
for payloads, lifetimes, and validation details.

## Build and Start (after implementation)

Run from the repository root:

```sh
npm ci
npm run typecheck
npm run build
npm run test:unit
npm run test:contract
npx playwright install chromium
npm run test:e2e
```

The implementation must define these scripts with the following results:

| Script | Required behavior |
| --- | --- |
| `build` | Emit bundled `dist/extension` and `dist/signaling`; no remote JS or production localhost endpoints. |
| `typecheck` | Strict checks for extension, service and shared protocol. |
| `test:unit` | Pure state/grid/ordering/validation/deadline tests, including durable-commit ack loss. |
| `test:contract` | Real WSS admission, bounds, idempotency, revocation, leases, TTL and restart checks. |
| `test:e2e` | Separate persistent profiles, real extension contexts, fixtures, hostile page and tab/gesture checks. |
| `dev:signaling` | Start the configured TLS endpoint on port 8443 with TTL SQLite storage. |
| `dev:fixtures` | Serve the HTTPS page fixtures on port 4173 for movement/tab/security checks. |

For development, set `FLUFFYVAS_SIGNALING_URL=wss://localhost:8443/v1/signal`
when building, and provide `FLUFFYVAS_TLS_CERT`, `FLUFFYVAS_TLS_KEY`, and
`FLUFFYVAS_SESSION_DB` as local absolute paths to the signaling process. Then run:

```sh
npm run dev:signaling
```

In another terminal start `npm run dev:fixtures`. Local certificates, database files,
logs, build output and browser profiles must be ignored by Git. The implementation must
validate configuration and refuse a production build using ws/http or localhost service
URLs. For two computers, rebuild against the same reachable, trusted WSS origin and
include that exact host permission. Localhost on one computer is not the other computer.

In each browser's extensions page, enable developer mode and load `dist/extension`.
Open the popup, review consent and connection metadata, grant desired test-site access,
and visit `https://localhost:4173` on local profiles or a reachable equivalent fixture host.

## Acceptance Walkthrough

1. **Pairing / SC-001, SC-002, SC-009**: With one installation, verify the canvas stays
   covered and non-editable. Create/copy a private invite in the trusted popup; accept
   it on the second computer. Both must progress through connecting/synchronizing to
   Connected before showing editable pixels. Reject self-pairing, a third installation,
   a consumed/cancelled invite, and an invite older than ten minutes.
2. **Drawing / SC-003, SC-004**: Select each color; click and draw diagonal/fast strokes.
   Verify all traversed cells, local-only color selection, and pending vs confirmed marks.
   Draw simultaneously on separate and identical cells; compare final grid hashes.
   Use the spec's 100 ms maximum RTT, no-loss, 100 changed-pixels/second/participant
   workload for latency measurements, not an unspecified internet connection.
3. **Tab following / SC-005**: Exercise 30 tab switches/reloads/navigation events, rapid
   focus changes and multiple windows. Confirm one active local view, consistent pixels,
   no extra pairing, and renewed proof before editing. On browser-owned pages, popup
   status and Leave remain available and no overlay is injected.
4. **Placement / SC-006**: Drag each edge; release outside the overlay; scroll both axes;
   zoom and resize; test transformed body/root fixtures and competing page popovers.
   Confirm no accidental paint, click-through or text selection; at most one displayed
   pixel of position drift while scrolling; compact controls remain reachable.
5. **Loss and recovery / SC-002, SC-007, SC-008**: Disconnect the physical network or
   inject RTC adapter loss, including during commit. Canvas locks within five seconds
   from the last valid proof and no offline stroke is queued. Restore within ten minutes;
   both replicas recover matching confirmed work before unlocking, with discarded pending
   work disclosed. A failed attempt offers Retry/Leave within 30 seconds.
6. **Revocation and service restart / SC-007, SC-010**: Stop WSS while RTC remains alive;
   lease expiry must lock drawing. Restart with the same SQLite volume; reauthorize both
   slots, create a new generation, and synchronize before editing. Revoke a participant
   and verify it cannot reconnect. Test normal Leave, offline Leave and ten-minute expiry;
   inspect local/service storage at the applicable deletion deadline and before hydration.
7. **Hostile input / SC-009**: Exercise malformed/oversized frames, invalid cells/colors,
   stale generations, duplicate counters, forged senders, and candidate/admission floods.
   A hostile page must not redeem an unrelated frame mount, observe canvas arrays,
   retrieve credentials, invoke storage/network operations, or submit drawing intents.
   Test extra page-created copies of the web-accessible frame and expired view leases.
8. **Privacy / SC-009, SC-010**: Inspect signaling payloads, storage and diagnostics with
   synthetic data only. No pixels/snapshots on signaling, no page URLs/content/history,
   no raw credentials/SDP in logs. Check session-table deletion, bounded journals and
   exclusion from backups; inspect extensions again after expired browser restart.
9. **Accessibility / SC-011, SC-012**: Complete non-drawing controls using keyboard and
   accessible names, visible focus and text status; verify palette selection without
   relying only on color. In usability checks, record the ten participants' independent
   ability to identify readiness and next actions.
10. **Internet/STUN-only boundary**: On two real computers on different reachable networks,
    confirm a direct candidate pair and bidirectional pixels. Repeat on an intentionally
    restrictive path: bounded failure with actionable text is the required result when
    no direct candidate succeeds. Never treat lack of TURN as a universal-connectivity pass.

## Mandatory Fault-Injection Cases

- Drop the final `commit_ack` after both persisted COMMIT: recovery preserves that revision.
- Cut transport after only PREPARE: never claim delivery; preserve any later discovered
  COMMIT, otherwise discard prepared-only work with notice.
- Terminate the worker while the offscreen document is live; restore broker bindings
  without duplicating the peer or admitting a stale view.
- Terminate offscreen/browser after a durable write; restore only within unexpired
  membership and with both participants, fresh leases and identical snapshots.
- Suspend timers longer than five seconds, then attempt an edit before a delayed timer
  callback: readiness must be rechecked and the edit denied.
- Roll the wall clock backward or replay old leases/pongs: no extension of authorization.
- Fill the bounded buffer or fail a storage write: lock/pause explicitly, do not claim
  confirmation, grow unbounded queues, or duplicate a stroke after retry.

Browser HTTP request mocking does not control WebRTC UDP. Use deterministic adapter
faults for exact protocol cuts and real OS/router/network controls for direct-path tests.
Use a fake clock only for deterministic TTL tests; repeat at least one real 600-second
expiry test and one two-computer recovery before release.

## Evidence to Record

Record build/Chrome versions, candidate path, synthetic workload, pass/fail per SC-001–SC-012,
latency percentiles, final grid equality, readiness deadlines, deletion observations,
and safe fixed error codes. Do not attach real drawings, invitations, tokens, full SDP,
IP addresses, or browsing data to committed test artifacts. Human network/security review
must verify the flow against the constitution and the explicit STUN metadata exception.
