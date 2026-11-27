# Data Model: Shared Pixel Canvas

This document defines logical records and validation, not implementation classes or SQL.
All protocol identifiers are opaque; never derive them from page URLs or personal details.

## Shared Constants

| Value | Constraint |
| --- | --- |
| Protocol version | Integer 1; unknown versions fail closed |
| Session/invitation/installation/operation IDs | 128 cryptographically random bits, base64url |
| Invitation secret and participant capability | 256 cryptographically random bits, base64url |
| Canvas | 64 × 64 cells, row-major; exactly 4,096 integer palette indices |
| Palette | 0 white, 1 black, 2 red, 3 orange, 4 yellow, 5 green, 6 blue, 7 purple |
| Color values | `#FFFFFF`, `#000000`, `#E53935`, `#FB8C00`, `#FDD835`, `#43A047`, `#1E88E5`, `#8E24AA` |
| Pixel coordinate | Integer x/y in 0–63; palette index in 0–7 |
| Revision/generation/counters | Non-negative safe integers; overflow ends session safely |
| Snapshot hash | SHA-256 over version, session ID, revision, watermarks, and exact grid bytes |
| Invitation/recovery TTL | 600 seconds; service time is authoritative for persisted expiry |
| Live proof/authorization | At most 5 seconds; challenged every 1 second |

## Installation

- `installationId`: random local identifier, independent of sites/tabs.
- `preferences`: normalized viewport position and selected palette index.
- `activeSessionId`: at most one active or pending pairing.
- `pendingTermination`: optional session ID and expiry only, preventing accidental local resume;
  contains no canvas, invitation secret, or participant capability.

Local preferences survive until reset/removal. Session membership records are deleted on
Leave or expiry. Installation IDs are not an account, a verified human identity, or a
security proof by themselves; capabilities authorize session operations. Self-pairing
checks compare IDs from the trusted extension, not arbitrary human identity claims.

## Invitation (service)

- `invitationId`, `sessionId`, `ownerInstallationId`, `createdAt`, `expiresAt`.
- `secretDigest`: SHA-256 of a high-entropy invitation secret; never store its raw value.
- `createRequestId`, `acceptedRequestId?`: bounded idempotency metadata.
- `state`: pending, consumed, cancelled, expired; only pending admits a new guest.

Transitions: create → pending; atomic successful acceptance → consumed and occupied guest
slot; cancel/replacement → cancelled; TTL → expired. Delete the invitation secret digest
on consumption, cancellation, or expiry. Keep only non-secret idempotency metadata until
the session expires. A retry of the same join requires the already chosen guest capability;
knowing the invitation alone cannot retrieve the consumed session result.

## Session Membership (service)

- `sessionId`, `ownerSlot`, `guestSlot?`, `createdAt`, `recoveryExpiresAt`, `generation`.
- Each occupied slot has `installationId`, `participantId`, `capabilityDigest`, and
  current signaling connection identity; owner is the fixed sequencer.
- `negotiationFingerprint` per slot and generation; authenticated SDP supplies the value.
- `lastMutualContactAt`: renew only when both authenticated participants report fresh
  peer proof for this generation; one participant cannot extend the other's presence.
- `state`: awaiting guest, active, interrupted, ended/expired (terminal, then deleted).

Admission is transactional. There is exactly one owner and at most one distinct guest;
a slot's authenticated socket replacement fences its older socket. Generation advances
only through an authenticated owner's negotiation request after both slots reauthorize.
Service restart preserves unexpired membership, not readiness or a transport connection.

SQLite stores identifiers, digests, and deadlines only. No canvas exists on the service.
Delete ended/expired records and their idempotency entries; no session-table backup or
raw credential logging is permitted. Enforce expiry on every read as well as the sweep.

## Peer Session State (extension only)

- `sessionId`, `participantId`, `role`, `peerParticipantId`, `capability`, `generation`.
- `peerFingerprint`, `protocolVersion`, `recoveryExpiresAt`.
- `committed`: `{revision, grid[4096], hash, ownerWatermark, guestWatermark}`.
- `prepared?`: at most one `{revision, baseRevision, batchId, changes, grid, hash, watermarks}`.
- `commitDecision`: latest durably decided revision/hash, written atomically with its snapshot.
- `latestOperationDigest` per actor: validates exact repeats of the current operation.
- `pendingProposal?` and unsubmitted buffer: volatile only; at most 512 cells per actor.

Keep a committed snapshot and at most one prepared snapshot in one versioned trusted-local
storage record. Write before issuing protocol persistence acknowledgments. On storage
failure, lock and report an error; do not acknowledge or claim delivery. Sensitive recovery
records have an absolute deadline and are excluded from sync/history/export facilities.

Deduplication uses actor-scoped monotonic operation counters plus the latest operation digest.
A counter below the committed watermark returns STALE_OPERATION without mutation; its
historical payload is not retained or compared. At the watermark, compare the retained
digest: an exact repeat returns the latest status and altered content is a protocol error.
A new counter must exceed the watermark; gaps are allowed for discarded reserved input
and do not imply that skipped operations were accepted. An outstanding prepared counter
must match its retained digest. Only one proposal per actor and one prepared revision
may be outstanding.

## Connection Readiness (volatile)

- `state`: not-connected, waiting, connecting, synchronizing, connected, reconnecting, error.
- `attemptId`, cancellation owner, overall attempt deadline, attempt count.
- `serviceLease`: authenticated session/generation, outstanding challenge nonce/issue time,
  and local monotonic expiry bounded from challenge issuance, not response arrival.
- `peerProof`: outstanding challenge nonce, issue time, matched response, expiry.
- `appliedRevision/hash`: last mutually acknowledged synchronization point.

Connected requires authorized membership, a current channel, valid peer proof and service
lease, and a completed matching-state synchronization/ready exchange. During ordinary
drawing, the one known in-flight prepared/commit revision is expected replica lag and
does not itself invalidate Connected; unknown divergence or lack of progress does.
A UI view additionally
needs the worker's current active-view lease. Every failed condition locks input. After
suspension/restart, previously persisted readiness is never trusted; obtain fresh proof.

## Overlay View (extension routing only)

- `tabId`, `windowId`, parent top-frame `documentId`, actual child `frameId/documentId`.
- `mountCapabilityDigest`: single-use, random, bound to this pending mount, expires in 5 seconds.
- `viewLeaseId`, `viewGeneration`, `leaseExpiry`: at most 5 seconds, renewed only for
  the focused supported top document. Revoke immediately on known focus/navigation change.
- `position`: normalized local coordinates, clamped after viewport/zoom changes.
- `selectedColor`: local palette index, never synchronized to the partner.

Only an authenticated active frame receives pixels and may submit intents. The content
shell receives position and mount bootstrap only. Stale frames are cleared/covered when
revoked; frame-local expiry also locks if worker notification is delayed. Pairing secrets
are never included in frame bootstrap, frame URLs, DOM attributes, or page messages.

## Deletion and Recovery Invariants

1. Explicit local Leave deletes the local drawing, raw capabilities, and prepared work
   before showing the local locked result; do not reuse that installation's old session.
2. When reachable, service revocation is transactional and the online partner clears
   on notice within five seconds. If service/peer are unreachable, show pending remote
   termination honestly; no peer may draw without fresh proof, and remote records expire
   within the original recovery window without renewed mutual contact.
3. An inactive extension purges expired records before UI hydration. A late browser
   timer never extends a session; clock rollback cannot extend server-authorized expiry.
4. Recovery preserves any valid durable COMMIT, including one whose acknowledgment was
   lost. Prepared-only and volatile unsubmitted work may be removed with notice.
5. A mismatched hash at the same revision, an impossible revision jump, or a role/session
   mismatch remains locked. Do not silently start a blank canvas or overwrite confirmed work.
