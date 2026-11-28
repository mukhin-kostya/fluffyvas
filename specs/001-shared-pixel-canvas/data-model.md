# Data Model: Direct Two-Person Canvas

Governing model: constitution v2.0.0. Every connected peer remains untrusted.
Pairing has no account, mandatory private-channel or human-identity-verification field.

All records are local to one extension installation. There is no remote application
store, participant registry, capability service, central time source or global quota.

## Constants and Validation

| Value | Constraint |
| --- | --- |
| Version | Integer 1; unknown versions fail closed |
| Session/invitation/installation/participant/challenge IDs | Random 128-bit base64url values |
| Generation/counter/revision | Non-negative safe integers; overflow ends the session safely |
| Peer/runtime `messageNo` | Positive safe integer scoped to sender plus authenticated generation/bound runtime channel; never a durable actor counter |
| Canvas | 64 × 64 cells, row-major; exactly 4,096 palette indices |
| Palette indices 0–7 | White, black, red, orange, yellow, green, blue, purple |
| Palette colors | `#FFFFFF`, `#000000`, `#E53935`, `#FB8C00`, `#FDD835`, `#43A047`, `#1E88E5`, `#8E24AA` |
| Manual code | At most 96 KiB encoded text, 64 KiB decoded bundle, SDP at most 48 KiB |
| Candidates | At most 64 in one complete description; never accept remote ICE-server configuration |
| Peer data frame | At most 16 KiB UTF-8 |
| Invitation / interruption retention | At most 600 seconds locally |
| Live peer proof / active-view lease | At most 5 seconds from challenge/lease issuance |

Exact message fields and structural limits are normative in
[peer-schemas.md](contracts/peer-schemas.md),
[runtime-schemas.md](contracts/runtime-schemas.md) and
[manual-pairing.md](contracts/manual-pairing.md). Every inbound message, including a
repeat, passes its exact schema and identity bounds; unknown types/additional properties
are rejected. These are closed records, not arbitrary caller-supplied property maps.

## Installation and Preferences

`installationId` is local random identity, not a verified human account. Keep local
viewport placement and selected color until reset/removal. Only one pending or active
session is permitted per installation; tabs are views, never additional participants.
No installation, page, URL, title or browsing-history registry is uploaded anywhere.

Use only `preferences.commit` for local writes. The registered current shell may write
normalized viewport position only; bound local popup/overlay controls may write position
and selected palette index. Actual sender/lease and local event provenance are checked
before the worker constructs a preference record. A peer or offscreen-derived request
cannot change preferences. There is no generic storage-key interface.

## Local Admission Windows (non-secret, installation state)

Keep one versioned fixed `localAdmission` record in extension-origin IndexedDB: at most three
generation-start timestamps and five invalid-import timestamps, plus the last observed
clock value needed to detect rollback. The singleton offscreen coordinator serializes
admission and atomically updates this fixed local record through native IndexedDB, which
it already owns; no generic runtime database or Chrome storage broker is exposed. These are
action timestamps, not message content, user identifiers or credentials. Do not store
codes, SDP, drawings, URLs, fingerprints or rejected payloads in this record.

Store wall-clock event times under the normal-device-clock assumptions below. In the live
coordinator, use a wall-time anchor plus monotonic elapsed time, not a popup's independently
reset stopwatch; revalidate the anchor after restart/resumption. Prune timestamps at age
>=60,000 ms before every
admission and when reporting the remaining wait. Count a code-generation start when
admitted, including later failure; count only imports determined invalid. At a full
window, reject work without appending timestamps or changing the deadline. Limit and
serialize the admission/validation path so concurrent requests cannot over-admit work.

Popup closure, worker/coordinator restart, navigation and Leave preserve the windows; the other
action remains available under its own limit and the one-negotiation rule. Discard an
expired record or empty timestamp list. Browser restart preserves only the unexpired
remainder of each 60-second window; no per-IP/global quota or independent-installation
anti-abuse claim is made. On invalid state/clock discontinuity, wait one
bounded 60-second interval from detection, then initialize empty windows; repeatedly
blocked attempts do not extend that wait. Purge expired timestamps on activation and
admission; these non-session timestamps never retain any session content or credentials.
This local wait never disconnects a live pair.

## Invitation and Manual Exchange (local)

Fields: `invitationId`, `sessionId`, `ownerInstallationId`, `ownerParticipantId`,
`createdAt`, `expiresAt`, live monotonic deadline, `offerChallenge`, exact exported
offer digest, pending peer connection identity, and state pending/selected/cancelled/expired.

The owner creates the offer. The guest creates its own participant ID and certificate
and returns an answer that binds its own fingerprint to the owner's offer hash, session,
invitation, role and challenge. Owner selects one exact answer; persist selection and
peer fingerprint before enabling drawing, reject all later different answers. Reimporting
the exact in-progress bundle is idempotent and does not replace a connection.

Each manual exchange has message 1 (offer) and message 2 (answer), scoped to its session,
fresh invitation ID and generation. Retain an accepted decoded-bundle digest and any
generated reply only while that exchange is pending. Exact repeats return existing
progress without new certificates, SDP application, generation increments or deadline
renewal. Clear full pending buffers on completion/cancellation/failure/expiry.

There is no global lookup of used/cancelled invitations. A remote copy may still parse
and generate a reply, but cannot obtain owner admission or an authenticated ready channel.
Pending codes remain in trusted extension memory/UI only and expire no later than the
invitation deadline; native connection failure can invalidate them earlier. A destroyed
initial pending connection requires fresh pairing, not resume of an unestablished session.

## Session Connection Key and Certificate (origin-private IndexedDB)

Fields: `sessionId`, `localParticipantId`, `role`, `localCertificate` as a structured-cloned
`RTCCertificate`, its SHA-256 fingerprint, and local creation/retention deadlines.
The certificate is never exported, embedded in manual codes, converted to JSON, or sent
through Chrome runtime messages. The offscreen owner uses native IndexedDB to store/load
it and supplies it in new peer connections. The worker coordinates same-origin deletion.

Both peers retain their original peer fingerprint in the session record. A new connection
must prove possession of the same private key through DTLS; a public fingerprint in a
copied bundle is not proof by itself. This pin provides connection-key continuity only,
not verified human identity or permission for arbitrary peer commands. Missing/expired/unreadable certificate means locked
fresh-pairing required, never silently rotated identity. Check native certificate expiry
before offering/resuming; a certificate cannot extend the session retention deadline.

## Established Session (origin-private IndexedDB)

Fields: `sessionId`, owner/guest participant and installation IDs, permanent role,
`localFingerprint`, `peerFingerprint`, `established`, issued owner generation,
last authenticated generation, `lastMutualContactWallTime`, `recoveryExpiresAt`, and
`lastSeenWallTime`. Only successfully authenticated generations advance the guest's
persistent accepted-generation watermark; untrusted pasted input is provisional.

`committed` contains revision, grid, hash, owner/guest operation watermarks and the latest
operation ID/digest for each nonzero actor watermark. `nextLocalCounter` is reserved
atomically before acknowledging a new local drawing intent, so a restart never reuses
a reserved operation counter; abandoned reservations may leave harmless gaps.
`prepared?` contains at most one candidate revision, base revision/hash, batch, grid,
operation digest and new watermarks. Atomically store committed snapshot/decision and
watermarks before sending persistence acknowledgments. Retain at most the latest
committed snapshot and one prepared snapshot, not drawing history.

Actor counter below the committed watermark returns STALE_OPERATION without mutation;
at the watermark compare the retained latest operation ID/digest. Exact repeats are
accepted with no new mutation, status frame or transaction acknowledgment; locally known
status may be read separately. Altered repeats fail. New counters must exceed the watermark; gaps from
discarded reservations do not imply that skipped work was accepted. Match a repeated
prepared operation to its retained digest. One proposal per actor and one revision globally
may be in flight. Volatile unsent cells are bounded at 512 per actor and never become
an offline queue.

Only established sessions with intact paired certificate/state can resume. Store the
certificate, membership, committed/prepared snapshots and retention deadline in the same
IndexedDB database; commit each state/retention change in one transaction. Transport-verified
contact renews BOTH session and certificate retention atomically, never beyond the native
certificate expiry. Preferences alone use Chrome JSON storage. Inconsistent records fail
closed before hydration; do not rotate identity to repair them.

## Bounded Peer Effects

The selected channel is not a trusted object source. A finite validator/reducer checks
type, role, session, generation, phase and retained operation before constructing pixel,
status or persistence effects. Current local context chooses the only affected session key;
a peer field never chooses database/store names, arbitrary keys or an internal command.

Recompute prepared grids/hashes/watermarks from the local base and validated bounded
changes. A guest-attributed operation must match its outstanding local proposal. Accept
snapshots only for an expected sync phase and retained history. The owner's durable commit
is the sole decision authority; a guest claiming a higher commit cannot promote owner
prepared state. Inconsistency locks without overwriting the local committed record.

Canvas/status output is typed and locally constructed; peer text/HTML/URL/selectors never
reach page controls. No peer effect changes local placement/color, permissions, browser
state, clipboard or unrelated storage. ACKs/hashes do not prove honest remote persistence;
convergence/durability describe conforming peers, while containment applies to all inputs.

## Bounded Local Replay Markers

On invitation cancellation/replacement or session Leave, atomically retain only non-secret
invitation/session IDs and their rejection deadline while deleting all content, descriptions
and identity material. Reject matching old codes locally. Markers expire when all locally
known codes could no longer be valid, at most 600 seconds after creation of the marker.
Keep at most 128 markers; if full, reject new pairings with an actionable capacity message
until expiry rather than evicting a still-needed marker. They are local replay protection,
not permanent history, credentials, contact discovery or a global revocation list.

## Connection Readiness and Negotiation (volatile)

Fields: connection state, one attempt/cancellation owner, owner-issued generation,
pending offer/answer digest and challenge, pinned peer fingerprint, local monotonic
work deadline, peer ping nonce/issue time/expiry, and applied synchronization revision/hash.

States: not-connected, gathering-offer, waiting-for-reply, gathering-reply,
waiting-for-owner, connecting, synchronizing, connected, reconnecting, error.
Only connected admits drawing. Initial/manual recovery requires authenticated DTLS,
matching session/roles/generation, completed state synchronization, and a fresh heartbeat.
Normal one-revision prepared/commit lag is allowed; unexplained divergence locks.
No service lease exists. Never persist readiness or trust an old open-channel indication.

`SessionStatus.recoveryRole` is the local retained owner/guest role, or null without an
established session. It selects recovery controls; it does not authorize peer commands.

`SessionStatus.proofExpiresInMs` is a local-output integer from zero through 5,000,
derived from the validated monotonic peer-proof deadline at status construction. It is
zero unless the protocol state also permits readiness. Receivers clamp it from their
own correlated request issuance, subtract elapsed time when forwarding, and never renew
authority from unsolicited events or delayed receipt. It is not a new retention window
or a peer-supplied status field. This allows the renderer/popup to expire Connected even
when an offscreen status notification is delayed, without disabling independent locked
view controls such as movement and Leave.

## Message Number Windows and Recovery Fences

Each authenticated peer channel has per-direction `nextSendMessageNo`, receive high-water
number, and at most 64 recent canonical frame digests. The exact number/duplicate rules
are in [peer schemas](contracts/peer-schemas.md). No historical payload log or replay-driven
acknowledgment loop exists. A structurally valid older repeat cannot apply pixels, repeat
persistence or refresh a heartbeat/retention deadline. Retained altered-number reuse is
a protocol violation. Count all received frames, including repeats, against ingress limits.

These windows are volatile and never authorize another channel. A replacement connection
requires a fresh persisted owner generation and original key continuity before resetting
message numbers. If the coordinator loses its live sequence context, it must close that
channel and recover through a new manual generation rather than guess a sequence number.
Operation counters, prepared operation digests and committed actor watermarks remain
durable; a new frame number cannot reapply an already committed operation after recovery.

Runtime channels have separate local `channelId`, per-direction message numbers and
bounded in-flight/digest/result records defined in [runtime schemas](contracts/runtime-schemas.md).
Bind them to Chrome's actual sender and current view, never to peer-supplied identifiers.
On port/worker-context loss, invalidate the old channel/lease and reconcile authoritative
coordinator state before a new user intent; do not automatically repeat an unknown action
under a new number. Results containing codes/pixels remain only in authorized volatile
contexts. No runtime dedup log becomes preference storage or survives session deletion.

Same-channel automatic recovery is limited to a quiescent established generation with
intact completed-handshake/state provenance and sequence windows, and no unresolved
proposal/preparation/commit at lock entry. It preserves those windows and requires a new
challenge from the current recovery attempt, never a pre-lock response or repeated
hello/sync/applied/ready. Check the gate in
[the peer recovery contract](contracts/peer-protocol.md#surviving-channel-quiescent-continuity-only).
The attempt is bounded by 30 seconds; protocol violations require explicit Retry as below.
Unresolved work, a valid transaction racing with the lock, lost continuity/sequence state,
channel closure or timeout requires manual replacement even if the old path is reachable.
Only a replacement generation performs full committed/prepared reconciliation and new
applied/ready proofs, using the same pinned certificates and a newer owner generation.
Ordinary healthy one-revision transaction lag alone does not trigger this recovery gate.
Time spent waiting
for a person to copy/paste is separate from bounded gathering/active connection work;
all waiting is capped by the remaining invitation/recovery lifetime and native ICE viability.

After an incoming schema/role/phase/size/rate violation, immediately close the channel,
lock drawing and palette, and set a local protocol-error/explicit-retry-required state.
Clear unsent gestures and number caches; preserve only the allowed confirmed/recovery
records until their original deadline. No automatic path recovery is allowed after this
error, and Retry does not itself renew retention. Never persist readiness across restart.

## Overlay View and Storage Access

Retain the existing worker-issued single-use mount capability and active-view lease,
bound to registered top-frame document and actual child tab/frame/document. Only one
focused supported view receives pixels or submits input. The page shell sees placement
and bootstrap only; the popup alone handles full pairing/resume codes.

Restrict preference JSON storage to `TRUSTED_CONTEXTS`; extension-origin IndexedDB is never exposed
through host-page messages or an arbitrary storage API. Content scripts cannot request
certificate or canvas reads. Preferences remain separate from expiring session material.

Denied/revoked permission invalidates the affected lease and removes its overlay without
changing membership, RTC or confirmed state. Popup site-access status is a separate local
enum from connection status. Requesting current-site access requires an explicit local
popup intent; grant restoration must issue a new view capability/lease, hydrate current
state and recheck live readiness. No automatic reprompt or peer-driven request exists.

## Expiry, Leave and Clock Assumptions

- Live readiness uses nonce-bound monotonic deadlines, checked before every edit and
  after resumption. Only authenticated mutual contact in an established synchronized
  session renews recovery retention; generating/importing a resume code cannot extend it.
- Across browser restart, use absolute locally stored expiry under normally maintained
  OS clocks. If the wall clock moved backward relative to persisted last-seen time, or
  records cannot be validated, require fresh pairing and purge expired/unsafe material.
  There is no trusted global clock or protection from a hostile OS/storage owner.
- Leave closes the peer connection and deletes local canvas, prepared data, SDP/ICE buffers,
  session credentials/certificate and full invitation data immediately. Only the bounded
  non-secret replay markers above may remain until their deadline. Send best-effort Leave
  before closure when possible. Do not keep a credential-bearing revocation outbox.
- A notified online partner clears within five seconds. An unreachable partner locks on
  proof expiry, retains only its own bounded recovery state, and deletes it at local expiry
  or before UI on next activation. No side can remotely erase external copied codes.
- Old codes cannot recreate a missing/ended local session: never restore membership from
  a code alone. Fresh pairing always gets a new session ID and blank drawing.

## Task Field Index

The following Entity.field names provide stable citations for task generation. They name
the values already defined above, including unnamed prose values (for example a monotonic
deadline or recent-digest window); they introduce no new limits, storage permissions or
wire aliases. Group names are local model concepts, not arbitrary database keys. The
linked definitions and their referenced exact schemas remain canonical. A missing prepared
record is represented by the explicit nullable form required at its wire boundary.
Only values permitted across a message boundary have a wire representation; native
certificates and unrelated local metadata remain private as defined above.

Protocol fields name the corresponding constants in the validation table. Snapshot grid
means the validated palette array in storage and the fixed pixel string on JSON boundaries.
Connection attempt ownership and OverlayView.active name the single-local-owner invariants;
clockAnchor/fallbackDeadline name the already required live clock and bounded fallback wait.
Those two LocalAdmission addresses describe live control state alongside the persisted
timestamp record; they do not authorize persisting a process-local monotonic reading and
trusting it after restart.

| Constrained field addresses | Canonical definition |
| --- | --- |
| `Protocol.version`, `Protocol.idBytes`, `Protocol.counterMax`, `Protocol.canvasWidth`, `Protocol.canvasHeight`, `Protocol.pixelCount`, `Protocol.palette`, `Protocol.paletteColors`, `Protocol.manualCodeMaxBytes`, `Protocol.manualJsonMaxBytes`, `Protocol.sdpMaxBytes`, `Protocol.candidateMaxCount`, `Protocol.peerFrameMaxBytes`, `Protocol.invitationMaxMs`, `Protocol.recoveryMaxMs`, `Protocol.proofMaxMs`, `Protocol.leaseMaxMs` | [Definition](#constants-and-validation). |
| `Installation.installationId` | [Definition](#installation-and-preferences). |
| `Preferences.position`, `Preferences.color` | [Definition](#installation-and-preferences). |
| `LocalAdmission.generationStarts`, `LocalAdmission.invalidImports`, `LocalAdmission.lastSeenClock`, `LocalAdmission.clockAnchor`, `LocalAdmission.fallbackDeadline` | [Definition](#local-admission-windows-non-secret-installation-state). |
| `Invitation.invitationId`, `Invitation.sessionId`, `Invitation.ownerInstallationId`, `Invitation.ownerParticipantId`, `Invitation.createdAt`, `Invitation.expiresAt`, `Invitation.monotonicDeadline`, `Invitation.offerChallenge`, `Invitation.offerDigest`, `Invitation.pendingConnectionIdentity`, `Invitation.state`, `Invitation.acceptedBundleDigest`, `Invitation.pendingReply` | [Definition](#invitation-and-manual-exchange-local). |
| `SessionKey.sessionId`, `SessionKey.localParticipantId`, `SessionKey.role`, `SessionKey.localCertificate`, `SessionKey.fingerprint`, `SessionKey.createdAt`, `SessionKey.retentionDeadline`, `SessionKey.nativeExpiresAt` | [Definition](#session-connection-key-and-certificate-origin-private-indexeddb). |
| `Session.sessionId`, `Session.ownerParticipantId`, `Session.guestParticipantId`, `Session.ownerInstallationId`, `Session.guestInstallationId`, `Session.role`, `Session.localFingerprint`, `Session.peerFingerprint`, `Session.established`, `Session.issuedGeneration`, `Session.lastAuthenticatedGeneration`, `Session.lastMutualContactWallTime`, `Session.recoveryExpiresAt`, `Session.lastSeenWallTime`, `Session.nextLocalCounter`, `Session.committed`, `Session.prepared` | [Definition](#established-session-origin-private-indexeddb). |
| `CommittedSnapshot.revision`, `CommittedSnapshot.grid`, `CommittedSnapshot.hash`, `CommittedSnapshot.ownerWatermark`, `CommittedSnapshot.guestWatermark`, `CommittedSnapshot.lastOperations` | [Definition](#established-session-origin-private-indexeddb). |
| `PreparedSnapshot.baseRevision`, `PreparedSnapshot.baseHash`, `PreparedSnapshot.revision`, `PreparedSnapshot.hash`, `PreparedSnapshot.operation`, `PreparedSnapshot.grid`, `PreparedSnapshot.ownerWatermark`, `PreparedSnapshot.guestWatermark` | [Definition](#established-session-origin-private-indexeddb). |
| `PixelOperation.actorId`, `PixelOperation.counter`, `PixelOperation.operationId`, `PixelOperation.operationDigest`, `PixelOperation.cells` | [Definition](#bounded-peer-effects). |
| `ReplayMarker.invitationId`, `ReplayMarker.sessionId`, `ReplayMarker.createdAt`, `ReplayMarker.rejectUntil` | [Definition](#bounded-local-replay-markers). |
| `Connection.state`, `Connection.attemptOwner`, `Connection.generation`, `Connection.offerDigest`, `Connection.answerDigest`, `Connection.challenge`, `Connection.peerFingerprint`, `Connection.workDeadline`, `Connection.appliedRevision`, `Connection.appliedHash` | [Definition](#connection-readiness-and-negotiation-volatile). |
| `PeerProof.nonce`, `PeerProof.issuedAt`, `PeerProof.expiresAt`, `PeerProof.messageNo` | [Definition](#connection-readiness-and-negotiation-volatile). |
| `SessionStatus.recoveryRole` | [Definition](#connection-readiness-and-negotiation-volatile); role-specific local controls are implemented in T049. |
| `SessionStatus.proofExpiresInMs` | [Definition](#connection-readiness-and-negotiation-volatile); exact local output shape is in contracts/runtime-schemas.md. |
| `PeerMessageWindow.nextSendMessageNo`, `PeerMessageWindow.lastReceivedNo`, `PeerMessageWindow.recentDigests`, `PeerMessageWindow.generation` | [Definition](#message-number-windows-and-recovery-fences). |
| `RuntimeChannel.channelId`, `RuntimeChannel.nextSendMessageNo`, `RuntimeChannel.lastReceivedNo`, `RuntimeChannel.recentDigests`, `RuntimeChannel.inFlight`, `RuntimeChannel.cachedResults` | [Definition](#message-number-windows-and-recovery-fences). |
| `VolatileInput.cells`, `VolatileInput.pendingProposal`, `VolatileInput.preparedRevision` | [Definition](#established-session-origin-private-indexeddb). |
| `OverlayView.mountCapability`, `OverlayView.mountDeadline`, `OverlayView.parentDocumentId`, `OverlayView.tabId`, `OverlayView.frameId`, `OverlayView.documentId`, `OverlayView.leaseId`, `OverlayView.leaseDeadline`, `OverlayView.active` | [Definition](#overlay-view-and-storage-access). |
