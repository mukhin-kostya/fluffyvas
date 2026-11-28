# US1: manual pairing and authorized initial canvas

Date: 2026-11-28. Scope: T019–T030. This increment establishes a pair and shows its
initial white canvas; collaborative pixel transactions belong to US2.

Implemented flow:

1. An explicit trusted-popup consent starts a bounded complete offer or reply.
2. The reply binds the exact decoded offer bytes, challenge, membership and certificate
   pins; one serialized invitation selects one answer. Invalid local imports preserve
   an unrelated healthy peer. Exact pending reimports reuse the existing reply/deadline.
3. One native reliable ordered WebRTC channel proves the selected key and completes
   hello, blank summaries/snapshot, durable applied state, ready proofs and a new
   heartbeat. Establishment is persisted only after that fresh contact; channel-open
   or candidate discovery alone cannot unlock the canvas.
4. The popup explicitly requests current-site access. The worker mounts only the current
   granted document, and a single-use capability binds its exact iframe to a separate
   issuance-bounded five-second view lease. Ordinary HTTP pages are supported too.
5. Leave locks and clears local volatile/code state immediately, then atomically deletes
   current-session content/key records while preserving installation/preferences and
   bounded admission/replay protection. The reachable conforming peer also clears.
   The UI explains that unreachable peers and external clipboard/message copies have
   their own lifetime; it makes no unconditional remote-deletion claim.

Executed checks:

- `npm run typecheck`: passed.
- `npm run test:unit`: 27 passed, including answer selection/idempotency, exact deadline
  boundaries, local runtime authorization and single-child lease reservation/consumption.
- `npm run test:contract`: 9 passed in native Chromium. This includes two isolated
  installations, both code handoffs, altered transcript rejection, invalid/oversized/
  self/cancelled imports, unchanged established state after invalid local input, atomic
  rolling limits across restart/rollback, and replay-marker expiry. A separate integrated
  test uses the actual popup → worker → offscreen flow and renders a white 64×64 canvas
  after a site grant. Revocation removes the frame without ending either peer session.
- `npm run test:e2e`: 3 passed against the production bundle: local entries, clean popup,
  explicit consent/privacy guidance and no solo drawing.
- `npm run check:build` and `git diff --check`: passed. Production excludes all native
  probes, test bridges and the private native transport replacement. The pinned hash
  dependency's MIT notice is packaged. The initial popup was also visually inspected.

The private test package still uses native RTCPeerConnection, native certificates,
native IndexedDB and DTLS. Its build-time-only factory asserts the production discovery
configuration, then gathers host candidates without external STUN. Isolated test profiles
allow loopback candidates and disable mDNS to avoid external adapter/discovery variability.
There is no runtime test/fallback switch in the production package. The production ICE
configuration remains exactly `stun:stun.cloudflare.com:3478`.

The primary site test begins without a grant, clicks the application's native access
request and verifies that no frame appears before acceptance. Browser acceptance is
represented through Chrome's own extension-management surface plus activation of only
that already-granted optional fixture origin. This is isolated test tooling, not an
application permission path. Actual human interaction with Chrome's access UI remains
part of release/usability evidence.

Actual external discovery on this machine did not complete within the 30-second work
budget. The attempt was stopped, with no partial offer treated as complete and no relay
or hidden endpoint introduced. This report does not claim a successful Cloudflare or
two-physical-computer connection; that acceptance remains pending in T074.

Implementation alignment: the minimum lease authority is implemented directly in
`src/background/view-leases.ts`, which later tab-continuity work extends. Popup fixed
copy lives in `src/popup/copy.ts`; the corresponding task paths were updated. No P2
feature is needed for the first grant, mount, pairing or Leave flow.

Remaining: pixel proposals/durable commits, recovery/hydration, tab following, edge
dragging, integrated hostile-peer/performance/privacy acceptance and actual human/network
release observations. No pass for those later stories is implied here.
