# Research: Server Connection for Shared Drawing

**Date**: 2026-11-29. **Scope**: design research only; no dependencies installed, server
created, deployment performed or implementation tests claimed. Three read-only research
agents examined hosting, protocol failure cases and the existing extension migration.

## R1. Hosting and budget

**Candidate**: TypeScript on Cloudflare Workers Free with SQLite Durable Objects and
hibernating WebSockets; one room authority per object. A small admission authority
issues expiring creation grants and bounds new rooms. Production uses the account's
free workers.dev endpoint, avoiding a domain purchase.

**Rationale**: A single room owner can serialize two members and save the current grid,
access hashes and operation receipts together. Free-plan hard failures protect against
automatic overage charges; a paid account's included allowance is not equivalent.

**Alternatives considered**: Render Free has ephemeral storage/no free persistent disk
and a time-limited free database. Koyeb Free lacks persistent volumes. Adding a second
managed database introduces another lifecycle and deletion boundary. An existing
self-managed host can avoid provider PITR but requires an available maintained host.

**Open decision**: Cloudflare's SQLite storage supports provider point-in-time recovery
for 30 days. No documented switch disabling that history or proof that deleteAll erases
it was found. The owner has been asked whether to accept disclosed provider history,
use an existing self-managed host, or require additional protection. Final hosting and
privacy gates depend on that answer; application deletion must not be presented as
physical erasure of provider recovery copies. No answer is inferred from elapsed time.

**Sources**, checked 2026-11-29:
- [DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).
- [SQLite storage/PITR](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).
- [Storage access](https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/).
- [Data security](https://developers.cloudflare.com/durable-objects/reference/data-security/).
- [Render Free](https://render.com/docs/free).
- [Koyeb instances](https://www.koyeb.com/docs/reference/instances).

## R2. Free capacity is a bounded hobby deployment

The current technical pricing document gives 100,000 DO requests/day, 13,000 GB-s/day,
5 million SQLite rows read/day, 100,000 rows written/day and 5 GB stored. Free exhaustion
fails operations; daily counters reset at 00:00 UTC. WebSocket incoming messages have a
20:1 compute-request ratio; alarm scheduling and deletes count as writes. These values
are provider limits, not a throughput promise. The Worker HTTP request/CPU limits apply
separately. Prefer the technical pricing page over inconsistent marketing tables.

**Design consequence**: No paid plan/bindings or automatic upgrade; exhaustion is a
visible capacity error with local Leave and fail-closed expiry. Public no-account
admission cannot guarantee availability against quota-exhaustion abuse. Gateway bounds
limit application work but do not establish provider-level DoS immunity.

**Arithmetic, not measurement**: One fresh paired contact every two seconds costs about
43,200 contact-state writes/day for a continuously active room. Rearming its expiry alarm
every round would nearly double that; retain the existing alarm and reschedule only when
it fires before the advanced deadline. At 20 accepted batches/s, drawing alone can add
72,000 state writes/hour. The normal short acceptance workload does not promise that
rate indefinitely on Free. Count actual storage statements and all admission/connection
writes during implementation; reserve headroom and expose capacity exhaustion.

[Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and
[DO limits](https://developers.cloudflare.com/durable-objects/platform/limits/).

## R3. Extension ownership

**Decision**: Own WSS and room state in the MV3 service worker; retain Chrome 133 minimum.
Chrome 116+ supports WebSocket traffic resetting the worker idle window. Presence traffic
is still necessary for application readiness; transport activity does not guarantee
survival through suspension, process exit or an extension update.

Remove the offscreen document, permission and coordinator bridge. Its current creation
reason is WEB_RTC, which is not a valid justification after removing WebRTC. Preserve
native sender validation, active-document leases, isolated overlay and local preferences.

**Alternatives rejected**: Moving ownership to popup/content loses it on ordinary browsing;
keeping an offscreen page under an invented reason misstates its purpose.

[Chrome WebSockets](https://developer.chrome.com/docs/extensions/how-to/web-platform/websockets),
[worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle),
[offscreen API](https://developer.chrome.com/docs/extensions/reference/api/offscreen).

## R4. Room authority and bounded outcomes

**Decision**: Service-authoritative current snapshot and total revision order. Replace
owner/guest prepare/commit rather than running two authorities. Each member has one
submitted operation outstanding until partner confirmation; at most two accepted but
unconfirmed revisions exist. Retain one last operation receipt per member, current
snapshot and common confirmation checkpoint, not drawing-version history.

Persist acceptance before returning it. Exact retained operation repeats return their
outcome; altered repeats fail. Older counters never apply again. Resume/gap recovery
uses the current full snapshot and durable watermarks, not an unbounded patch log.
Accepted-but-not-confirmed pixels survive restart and are reconciled rather than rolled
back. Only both members' applied acknowledgements can advance shared confirmation.

Readiness pins an immutable confirmed prefix and current member connections. Subsequent
accepted revisions must not invalidate that prefix immediately, or continuous drawing
would constantly lock itself. Join/resume synchronizes first; a new socket alone is not
proof of the partner or a recovered drawing.

## R5. Admission and resurrection protection

**Decision**: Separate invitation, member access and creation authorization. An invitation
contains a public locator plus a random secret; each member generates/saves its own
independent secret before submission. Room state stores credential hashes, never treats
an installation identifier as authentication, and admits exactly one selected guest.

Use a server-signed creation grant with an absolute short not-after, and persist its
room locator before transmitting create. Missing state may be initialized only by a
valid creation grant, never by join or resume. End markers outlive any still-valid grant
for that room. Replaying old material after marker cleanup cannot recreate the old room.
Opening retries and drawing retries have different identities and bounds.

No account-free design proves physical-device or human uniqueness against a custom
client inventing new installation identities. The installation singleton prevents
ordinary tabs/popups from opening concurrent sessions; room membership remains enforced
by separate access credentials and service admission.

## R6. Presence, recovery and deletion

**Decision**: Application-level paired challenge rounds at two-second cadence, five-second
issuance deadlines, immutable confirmed-prefix binding and current socket fences. Both
selected members must freshly answer. Persist mutual contact using challenge issuance,
not late response arrival. Only a completed two-member synchronized round renews the
ten-minute recovery deadline. Client UI proof is correlated to local request issuance;
restart/hibernation never restores a fresh lease from persisted status.

One bounded automatic recovery attempt lasts at most 30 seconds, then explicit Retry.
Protocol/admission failures require explicit Retry immediately. A join just before
invitation expiry consumes the invitation and receives its own at-most-30-second initial
synchronization period; it does not renew an unjoined invitation.

Leave retires local intent before I/O, clears local authority, and requests authenticated
whole-room termination through a separate bounded control path. Offline Leave cannot
promise acknowledged remote erasure or retain reusable credentials under a cleared claim.
Every admission/hydration/message checks absolute expiry before effects. Provider alarms
are cleanup scheduling, not an exact five-second delivery guarantee; an unavailable
runtime purges before serving again under the specification's inactivity exception.

[Alarms](https://developers.cloudflare.com/durable-objects/api/alarms/),
[hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/).

## R7. Tooling and verification

Retain existing strict TypeScript 6.0.3, Node 26.13.1, esbuild 0.28.2 and Playwright 1.65.1.
Current official npm metadata checked without installation: wrangler 4.169.1,
@cloudflare/vitest-plugin 1.10.1, vitest 5.1.2. The old vitest-pool-workers package is
deprecated; use the current plugin. Separate server types from DOM/Chrome types.

Workers-runtime tests verify storage/alarms; a separately started local runtime verifies
real sockets with Chrome. Per-file isolated storage does not support all DO WebSocket
tests; use dedicated socket integration fixtures. Exercise actual eviction/reconstruction,
not only reducer mocks. Synthetic inputs and aggregate reports only; no profiles,
connection codes, content, credentials or trace artifacts in CI.

[Workers testing](https://developers.cloudflare.com/workers/testing/),
[test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/),
[known issues](https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/).
