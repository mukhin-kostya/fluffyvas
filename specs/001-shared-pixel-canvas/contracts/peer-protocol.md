# Peer Data and Recovery Contract v1

## Channel and Readiness

The inviter creates one in-band negotiated `RTCDataChannel` named `fluffyvas-canvas-v1`
with `ordered: true` and default reliable delivery; do not set retransmission/lifetime
limits. Only accept one expected channel. Canvas traffic uses WebRTC DTLS; no pixels
or snapshots travel over STUN or manual pairing codes. Configure only
`stun:stun.cloudflare.com:3478` as the ICE server in v1.

Frames are UTF-8 JSON, at most 16 KiB after encoding. Every frame has
`{v: 1, type, sessionId, generation, payload}`. Unknown types/fields, wrong identities,
wrong generation, or invalid sizes cannot mutate state. Validate safe-integer revisions,
cell indices 0–4095, palette values 0–7, and array limits before allocating/copying.
Only the fixed inviter may sequence revisions. No peer becomes a replacement sequencer.

1. `hello`: role, participantId, peerParticipantId, supported version, advertised peer
   fingerprints, committed revision/hash, and prepared revision/hash if any. Bind fields
   to the selected complete offer/reply transcript and actual native DTLS peer identity.
   On resume, both fingerprints must equal the original stored pins; reuse the persisted
   per-session RTCCertificate. No canvas state is released before private-key proof.
2. `sync.summary` / `sync.snapshot`: reconcile the latest valid committed state as below.
3. `sync.applied`: revision/hash after durable installation on the receiver.
4. `ready`: matching revision/hash, generation and a fresh nonce challenge response.

Only unlock after pinned peer identity, both applied/ready proofs and a fresh RTC
heartbeat. No service lease or external admission authority exists. During normal commits,
expected lag of the single identified in-flight revision
is allowed without a full re-sync or disabling Connected. Unexplained divergence or
progress timeout locks. Readiness is not persisted. Re-synchronization or storage failure
locks immediately.
The owner persists each issued generation before exporting a resume offer. The guest
commits its accepted-generation watermark only after native DTLS proves the original
peer identity; a forged pasted number cannot advance it. Generation numbers fence
packets from superseded connections, including browser-restart and manual ICE negotiation. Do not send prior-generation pending input on a new channel.

## Proposals, Ordering, and Durable Commit

A cell update is `[cellIndex, paletteIndex]`. A `proposal` contains actor ID, actor-scoped
monotonic operation counter, random operation ID, and at most 128 cell updates. Preserve
cell order within a batch; later accepted changes win on the same cell. Each actor has
at most one outstanding proposal, and the sequencer has at most one revision in flight.

The inviter's own strokes enter the same proposal-validation queue as the guest's.
The sequencer takes the next valid proposal in receipt order and assigns exactly
`committedRevision + 1`; no wall-clock timestamps decide conflicts.

| Step / message | Required durable action | User-visible result |
| --- | --- | --- |
| 1. `proposal` | Actor reserves its operation counter; transient preview is marked pending. | No delivery claim. |
| 2. `prepare` | Sequencer persists candidate snapshot, base revision/hash, new revision/hash, operation identity and watermarks, then sends them. | Still pending. |
| 3. `prepared` | Follower validates against its committed base, persists the same prepared snapshot, then acknowledges revision/hash. | Still pending. |
| 4. `commit` | Sequencer atomically persists COMMIT decision, new committed snapshot, operation digest and watermarks, then sends decision. | Sequencer still pending until peer ack. |
| 5. `commit_ack` | Follower atomically installs matching committed snapshot, then acknowledges. | Follower may mark confirmed; it has evidence of both durable copies. |
| 6. ack received | Sequencer verifies revision/hash and removes prepared/transient pending state. | Sequencer marks confirmed; next revision may begin. |

Do not roll back a durable COMMIT just because its final acknowledgment was lost. The
follower may have confirmed work that the sequencer's UI still labels pending. Persistence
must complete before sending `prepared`, `commit`, `commit_ack`, or `sync.applied`.
Atomic records must include snapshot, commit decision, operation watermarks, and digest.

Stop-and-wait limits replica lag to one revision. Batches flush within 16 ms when idle,
subject to the one-revision limit. A counter below its actor's committed watermark returns
STALE_OPERATION without mutation or historical payload comparison. At the watermark,
compare the retained latest digest: return the latest committed status for an exact
repeat and reject altered content. New counters must exceed the watermark; gaps are
allowed after discarded reservations and do not mean skipped operations were accepted.
A duplicate outstanding prepared operation must match its retained digest. Exact retained
retransmissions are idempotent; no unbounded historical log is required.

## Recovery Rules

Drawing remains locked for the whole recovery, with both original authorized participants.
Compare committed and prepared summaries before discarding anything:

- Same committed revision/hash: keep it; discard only prepared-only work if neither
  participant has a corresponding durable COMMIT.
- One committed revision is exactly one ahead: accept it only when it matches the other's
  prepared revision, base, changes, hash, and actor watermarks; install it on the lagging peer.
- Same revision with different hashes, a jump larger than one, mismatched operation history,
  or a missing required prepared record: report `STATE_MISMATCH` and remain locked.
- Transfer the winning snapshot, persist it on both, exchange `sync.applied` and fresh
  readiness proofs, and only then clear covered state and unlock.
- Report discarded prepared/volatile work. A retained commit may become confirmed during
  recovery even if the initiating user previously saw it as pending.

Hashes detect inconsistency between trusted clients, not a malicious authorized partner.
Canonical snapshot digest input is ASCII `FV1` plus a zero byte, 16 raw session-ID bytes,
unsigned 64-bit big-endian revision and owner/guest watermarks, then 4,096 palette bytes.
Generation is excluded so a snapshot remains valid during same-session recovery.
A white initial grid has revision 0 and zero watermarks. Snapshot payload represents
pixels as a 4,096-character string of digits `0` through `7`, fitting within the frame limit.

## Heartbeats, Backpressure, and Limits

`ping` includes an unpredictable nonce and sender generation; `pong` echoes it. Challenge
every second and accept only a matching outstanding nonce. Proof expiry is bounded by
five seconds from the challenge's issuance, not from a late response. A nonce cannot be
replayed to extend readiness. Check monotonic elapsed time before every edit and after
visibility, process, or machine resumption; expired proof immediately covers/locks the UI.
Local session lifetime must remain valid and original peer identity must stay pinned.
Do not extend lifetime by generating or importing a resume code; only authenticated
mutual contact after completed synchronization can renew it. Before browser-restart
resume, validate the persisted certificate, paired record and local-clock assumptions
from [data-model.md](../data-model.md).

| Resource | Limit / behavior |
| --- | --- |
| Peer frame | 16 KiB UTF-8; reject before JSON parse |
| Batch | 128 cell updates |
| In-flight state | One proposal per actor; one prepared revision globally |
| Volatile pending input | 512 cells per actor; never retained as offline work |
| Drawing admission | 256 cell changes/second/actor, burst 512 |
| Message admission | 500 messages/second/peer, burst 1,000 |
| Data-channel bufferedAmount | Pause new drawing at 64 KiB; resume below 16 KiB only if still ready |
| Unacknowledged commit progress | After two seconds without progress, lock and synchronize/recover |

At a limit, stop the current gesture, show a pending/overload explanation, and never
pretend rejected cells were delivered. Never grow an unbounded application queue.
On disconnection, clear unsent transport/gesture buffers; never replay an offline stroke.
Offer/reply preparation and active connection work follow the separate bounded stages
in the plan; human code handoff is not an automatic networking retry. Existing paths may
recover within 30 seconds, but a replacement connection requires the manual resume
exchange in [manual-pairing.md](manual-pairing.md). Never send new SDP via STUN.
An explicit `leave` is a best-effort authenticated peer message. Close RTC and clear
local canvas, certificate/session material and pending codes regardless of delivery
success. There is no remote revocation endpoint. The other peer locks when proof expires
and deletes at its own deadline or next activation if it could not receive Leave.
