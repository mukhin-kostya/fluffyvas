# Exact Peer Schemas v1

This is the normative wire-shape companion to [peer-protocol.md](peer-protocol.md).
The finite allowlist below is exhaustive. All displayed object fields are required;
nullable means the field is present with either the stated value or JSON `null`.
No object admits additional properties, aliases, extension maps or optional fields.
Only a successful bounded decoder/schema/context check may construct typed effects.

## Scalars and Composite Values

| Name | Exact representation |
| --- | --- |
| `Id` / `Nonce` | Canonical unpadded base64url encoding of 16 random bytes, exactly 22 ASCII characters; decode and round-trip to reject noncanonical trailing bits. |
| `Digest` | SHA-256 as exactly 64 lowercase hexadecimal characters. |
| `Fingerprint` | SHA-256 DTLS fingerprint normalized to 64 lowercase hex characters without colons; it must also equal the selected native transport pin. |
| `UInt` | JSON number that is a non-negative safe integer, 0 through 9,007,199,254,740,991. |
| `Positive` | `UInt` greater than zero. No wraparound; exhaustion closes safely and requires fresh pairing. |
| `Role` | Exactly `owner` or `guest`; fixed by the selected manual exchange. |
| `Cell` | Exactly a two-element array `[index, color]`; integer index 0–4095 and integer color 0–7. |
| `Cells` | Array of 1–128 `Cell` values in operation order; repeated indices are allowed and the last change to that cell wins. |
| `Pixels` | Exactly 4,096 ASCII characters `0`–`7`, row-major, one palette index per cell. |

`State` is exactly `{revision: UInt, hash: Digest, ownerWatermark: UInt,
guestWatermark: UInt}`. The digest algorithm remains the snapshot algorithm in the
peer protocol. A state with revision zero has the white grid, zero watermarks, and its
locally computed initial digest; revision metadata alone never authorizes content.

`Operation` is exactly `{actorId: Id, counter: Positive, operationId: Id,
operationDigest: Digest, cells: Cells}`. `OperationStamp` is exactly
`{counter: Positive, operationId: Id, operationDigest: Digest}`.
`LastOperations` is exactly `{owner: OperationStamp|null, guest: OperationStamp|null}`.
A role's stamp is null iff its state watermark is zero; otherwise its counter equals
that watermark. Stamps must match locally retained operation history, not merely supplied
hashes. A role may only advance its own watermark through the accepted transaction.

The operation digest is SHA-256 of ASCII `FVO1`, one zero byte, the 16 raw session-ID
bytes, 16 raw actor-ID bytes, unsigned 64-bit big-endian counter, 16 raw operation-ID
bytes, unsigned 16-bit big-endian cell count, then each ordered cell's unsigned 16-bit
big-endian index and one color byte. Recompute locally. Session membership binds actor IDs.

`PreparedSummary` is exactly `{base: State, next: State, actorId: Id,
operation: OperationStamp}`. It describes the one locally durable prepared operation.
`next.revision` equals `base.revision + 1`, without overflow; its actor counter advances
that actor's base watermark and leaves the other unchanged. The peer cannot invent a
preparation or promote one into a commit by advertising this summary.

`TransactionAck` is exactly `{refMessageNo: Positive, revision: Positive, hash: Digest,
operationId: Id, operationDigest: Digest}`. The referenced peer-direction frame and
all fields must identify the one retained transaction and appropriate predecessor stage.

## Frame Envelope and Finite Payload Table

Every frame is exactly `{v: 1, type: Type, sessionId: Id, generation: UInt,
messageNo: Positive, payload: PayloadForType}`. `Type` is one of the fourteen literal
names below. The selected channel supplies the sender identity; a payload cannot select
another actor, local storage key, session, runtime command or peer connection.

| Type | Exact payload | Sender and accepted phase/correlation |
| --- | --- | --- |
| `hello` | `{role: Role, participantId: Id, peerParticipantId: Id, fingerprint: Fingerprint, peerFingerprint: Fingerprint, offerHash: Digest, readyChallenge: Nonce}` | Both peers, once per native channel/generation as their first new frame (`messageNo=1`) after pinned native DTLS. IDs/role/pins must match local selection; `offerHash` is the selected current initial/resume offer's exact decoded-byte digest. No state is installed from hello. |
| `sync.summary` | `{committed: State, lastOperations: LastOperations, prepared: PreparedSummary|null}` | Both peers, once after valid hello and before snapshot installation. Compare against local committed/prepared history under recovery rules. Initial pairing permits only the known initial state and null preparation/stamps. |
| `sync.snapshot` | `{state: State, lastOperations: LastOperations, pixels: Pixels}` | Owner only, once after both summaries and a locally valid reconciliation decision; guest accepts only its expected owner-authorized committed state. Locally recompute pixels/hash/watermarks/history. A snapshot cannot bypass a required retained preparation or replace a valid commit. |
| `sync.applied` | `{state: State}` | Both peers, after local durable installation of the selected snapshot, identifying exactly that state. Owner sends only after exporting the expected snapshot. |
| `ready` | `{state: State, challengeResponse: Nonce}` | Both peers, once after local installation and receipt of the peer's matching `sync.applied`. State must match; response must equal this receiver's own hello challenge. Fresh heartbeat proof is also required to unlock. |
| `proposal` | `Operation` | Guest only after the operational handshake; new drawing is admitted only while ready, or an exact idempotent/stale retry follows the rules below. Actor must be guest; at most one operation outstanding per actor. A valid lock-boundary race follows the recovery disposition below. Owner-local proposals never impersonate a guest frame. |
| `prepare` | `{base: State, next: State, operation: Operation}` | Owner only after the operational handshake, one expected revision at a time; apply new work only while ready. `base` equals guest's committed state and next revision is base+1. Guest-attributed work matches its retained local proposal; owner-attributed work advances only owner watermark. Recompute next state; a valid lock-boundary race follows the recovery disposition below. |
| `prepared` | `TransactionAck` | Guest only; `refMessageNo` identifies the owner's retained `prepare`. Guest has durably stored that exact preparation. Owner accepts only in the corresponding prepared-wait stage. |
| `commit` | `TransactionAck` | Owner only; `refMessageNo` identifies the guest's `prepared`. Owner has already atomically committed that preparation. Guest accepts only its matching retained preparation. |
| `commit_ack` | `TransactionAck` | Guest only; `refMessageNo` identifies the owner's `commit`. Guest has atomically installed that exact commit; owner accepts only its corresponding commit-wait stage. |
| `ping` | `{nonce: Nonce}` | Both peers after hello, including synchronization/locked recovery. Generate one every second; retain at most five outstanding challenges with local issuance/deadline and sent number. |
| `pong` | `{refMessageNo: Positive, nonce: Nonce}` | Both peers after hello, only as the answer to a received ping; reference the receiver's ping number and echo its nonce. An unexpired matching outstanding challenge may renew proof only to that challenge's issuance+5 seconds. |
| `leave` | `{}` | Both peers after hello, for this selected live session only; performs the fixed bounded lifecycle cleanup. No peer-chosen deletion keys or free text. |
| `reject` | `{refMessageNo: Positive, code: "STALE_OPERATION"|"STATE_MISMATCH", operationId: Id|null}` | Owner may reject a recognized stale guest proposal with its operation ID; either peer may report a mismatching expected `sync.summary`/`sync.snapshot` with null operation ID and then close/lock. Reference an actual received frame. No response to a reject. |

`INVALID_MESSAGE` and `RATE_LIMITED` are local protocol-error classifications, not wire
reject codes. Invalid input and inbound rate violations close immediately without an
error-response exchange. A `reject` never supplies display text or creates commit authority.
A stale proposal below the committed actor watermark can receive the defined
STALE_OPERATION reject without reconstructing historical content. At the watermark,
its retained operation ID/digest must match; an exact operation retry is an accepted
no-effect message, even if wrapped in a fresh next message number. It emits no new
committed-status message, prepare, commit, acknowledgement or persistence effect.
The same no-effect rule applies to an exact retry of the one retained outstanding
operation. The sender relies on the already reliably sent transaction response or,
on progress timeout, bounded state reconciliation; retries cannot request a historical
commit acknowledgement with invented correlation. Altered retained operations, impossible
phases or unsolicited future transactions are violations.

Readiness and transaction progress are separate local state. During the one identified
in-flight commit, expected prepared/committed lag is not unexplained divergence and does
not itself disable Connected. An exact `prepared`, `commit` or `commit_ack` matching the
retained transaction remains a valid phase transition if a reachability timeout has
already locked drawing; it cannot by itself unlock drawing or renew proof/retention.
A two-second progress stall locks and requires manual replacement/reconciliation if work
is unresolved; it cannot start a second same-generation handshake. Do not rewrite a
valid late transaction message as an unsolicited future message solely because UI is
locked. Numbered repeats still follow the earlier no-effect rule.

The synchronization sequence is hello from both, summaries from both, one owner snapshot,
local durable installation and applied proofs from both, ready from both, and fresh
heartbeat proof. Do not wait for peer ready before sending local ready once its conditions
are met. Owner commits only its locally durable record; a guest summary cannot authorize a
new owner commit. Impossible reconciliation remains locked and closes with STATE_MISMATCH.

Hello and the full sync/applied/ready sequence occur once per native channel/generation.
[Quiescent same-channel recovery](peer-protocol.md#surviving-channel-quiescent-continuity-only)
preserves that completed synchronization and the sequence windows; it emits only new
ping/pong liveness work, never another hello/snapshot/ready exchange. The new challenge
must be issued during the current recovery attempt; an older response cannot restore
readiness or renew retention. The fast path requires no unresolved transaction at entry.
An otherwise schema/context-valid proposal or prepare racing with that local lock is
not admitted, applies no pixels, and closes the old channel for ordinary manual recovery;
it is not treated as malformed solely because readiness changed in transit. All remaining
invalid-role/phase/correlation/limit cases still close as protocol violations. Full state
reconciliation, a progress stall with unresolved work or lost sequence context uses a
replacement generation with original pins, never an in-band re-run of this handshake.

## Numbering, Duplicates and Retransmission

Number frames independently in each sending direction within `(sessionId, generation)`.
Start at 1 and increment by exactly one for each new frame, including responses and
heartbeats. Do not reuse a number for new content. Keep `lastSentNo`, `lastReceivedNo`
and a ring of at most 64 `(messageNo, canonicalFrameDigest)` pairs per receive direction.
The ring stores digests, not a historical log of frames or canvases.

For every incoming frame, perform byte/rate/structural checks, exact full schema and
session/generation/native-sender/role checks, then number classification, and finally
phase/correlation checks for a new frame. Deduplication must precede phase transitions:
an exact old commit or acknowledgement does not become a violation merely because the
local state already advanced.

- Number `lastReceivedNo + 1`: validate its phase and correlations, then admit at most
  one reduction/persistence operation. Serialize validation/reduction with at most one
  bounded pending transaction; do not concurrently admit the same number twice. Advance
  the receive watermark only once the message is accepted; persistence failure locks.
  Acceptance includes schema/context-valid no-effect cases, such as an exact committed
  operation retry or stale pong: advance to that next number and record its digest once
  even though no canvas/session effect or wire response occurs. Otherwise the following
  legitimate new frame would be falsely rejected as a gap.
- Number at or below `lastReceivedNo`: it is a numbered repeat and produces no effects,
  response, readiness renewal, retention renewal or repeated storage write. If its digest
  is retained, it must match; changed content with a retained number is a violation.
  Older schema-valid repeats outside the ring are silently discarded without historical
  comparison. This permits bounded memory without trusting repeated input.
- A larger number is an invalid gap on this ordered reliable channel: close/lock. Do not
  allocate a gap buffer or request arbitrary history.

The canonical-frame digest is SHA-256 over ASCII JSON reconstructed from the validated
record using the exact field order shown in this document, no whitespace, ordinary decimal
safe integers, and array order preserved. A composite value uses its listed field order;
string values are restricted to the ASCII formats above and are JSON-quoted. Equivalent
input key order/escaping does not change this digest. Duplicate JSON keys are forbidden.

Native ordered reliable WebRTC handles delivery; v1 introduces no application frame resend
loop or general receipt-ACK type. If a caller retries an already sent frame on the same
live channel, it must reuse its number and exact canonical content; the receiver drops it.
Do not wait for a duplicate-triggered response: an earlier response uses native reliable
delivery, and stalled progress locks/reconciles within the existing timeout. Never ACK an
ACK, reject a reject, or let a repeated ping generate another pong. Numbers alone are not
persistence evidence: transaction acknowledgements, durable actor counters/digests and
commit state remain required.

Sequence/ring state is volatile for the surviving channel. ICE recovery of that same
channel preserves it. If either context loses the sequence state, it MUST NOT reuse that
channel/generation: lock, require the existing manual replacement exchange, persist a
strictly newer owner generation and start both directions at 1 only after original-key
DTLS authentication. Drop callbacks from retired local connection objects before dispatch.
A mismatching session/generation sent on the selected current channel is a violation.
Operation counters, watermarks and retained transaction digests survive generation changes;
old strokes must not be resent as new operations during recovery.

A schema-valid pong for a challenge that is no longer outstanding is stale and has no
effect, even if carried by a new number. A claimed reference beyond `lastSentNo`, or a
nonce that disagrees with an identified still-outstanding challenge, is invalid. Receipt
of a stale/duplicate response cannot extend its original deadline or renew retention.

## Bounded Decoder and Processing

Reject non-text RTC payloads. Fatal UTF-8 decoding and encoded byte length must be checked
before JSON allocation; a frame is at most 16,384 UTF-8 bytes. A bounded lexical preflight
checks valid JSON structure, at most five nested object/array containers (root depth 1),
at most 2,048 tokens, at most 12 properties per object, property names at most 32 decoded
ASCII characters, and no duplicate property names. Track property names only within that
bounded object. Reject excess before calling the JSON parser. Schema validation then
rejects unknown fields/types, non-finite or non-integer numbers, and invalid ASCII formats.
A string may have at most 4,096 decoded characters; only `pixels` may exceed 64. Arrays
are permitted only as Cells (128 entries) and two-number Cell tuples; null is permitted
only at the explicitly nullable fields. No recursion beyond the fixed schema depth.

Every frame, including duplicates, consumes inbound rate budget before parsing. Use
monotonic token buckets: 500 frames/second with capacity 1,000; validated incoming cell
changes use 256 cells/second with capacity 512 for that actor. A repeated retained
operation does not consume drawing admission twice, but its frame still counts. Process
at most one hashing/reducer/persistence chain at a time; keep at most 32 pending inbound
frames and at most 512 KiB total pending frame bytes. Queue admission failure is an
incoming processing-limit violation; do not buffer indefinitely or emit per-frame errors.
Drain checks byte/rate/schema before any state or storage effect, with no peer-controlled
keys or unbounded field walks. Snapshot hashing handles exactly 4,096 bytes and operation
hashing at most 128 cells. Discard the inbound queue when closing; confirmed state stays.

Any malformed/unknown/extra-field/wrong-context/unauthorized/oversized/inbound-limit
violation immediately closes the selected connection, leaves Connected and locks the
canvas/palette. Display only the locally selected protocol-error enum's fixed English
copy with Retry and Leave. Clear volatile/prepared-only work as recovery rules permit;
preserve durable committed work under the preexisting ten-minute recovery deadline and
do not extend it. Suppress automatic reconnection until explicit local Retry; Retry
requires original identity, synchronization and fresh readiness before editing. A normal
local outgoing buffer pause follows the separate backpressure policy and is not a peer
violation. No protocol error can grant page/browser/preference capabilities.
