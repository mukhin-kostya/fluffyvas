# Peer Data and Recovery Contract v1

## Channel and Readiness

The inviter creates one in-band negotiated `RTCDataChannel` named `fluffyvas-canvas-v1`
with `ordered: true` and default reliable delivery; do not set retransmission/lifetime
limits. Only accept one expected channel. Canvas traffic uses WebRTC DTLS; no pixels
or snapshots travel over STUN or manual pairing codes. Configure only
`stun:stun.cloudflare.com:3478` as the ICE server in v1.

Frames are UTF-8 JSON, at most 16 KiB after encoding. Every frame has
`{v: 1, type, sessionId, generation, messageNo, payload}`. The exact schemas, numbered
deduplication rules, structural bounds and sender/phase table are normative in
[peer-schemas.md](peer-schemas.md). Unknown types/fields, wrong identities,
wrong generation, or invalid sizes cannot mutate state. Validate safe-integer revisions,
cell indices 0–4095, palette values 0–7, and array limits before allocating/copying.
Only the fixed inviter may sequence revisions. No peer becomes a replacement sequencer.

1. `hello`: role, participantId, peerParticipantId, both selected fingerprints, selected
   offer hash and a fresh ready challenge; version is in the envelope. Bind fields to
   the selected complete offer/reply transcript and actual native DTLS peer identity.
   On resume, both fingerprints must equal the original stored pins; reuse the persisted
   per-session RTCCertificate. No canvas state is released before private-key proof.
2. `sync.summary` / `sync.snapshot`: exchange committed/prepared summaries, then the owner
   sends the one expected committed snapshot; reconcile history as below.
3. `sync.applied`: revision/hash after durable installation on the receiver.
4. `ready`: matching revision/hash, generation and a fresh nonce challenge response.

Initial pairing and each replacement generation unlock only after pinned peer identity,
both applied/ready proofs and a fresh RTC heartbeat. A temporary lock on the same channel
uses the narrowly defined continuity check below, not another handshake. No service lease
or external admission authority exists. During normal commits,
expected lag of the single identified in-flight revision
is allowed without a full re-sync or disabling Connected. Unexplained divergence or
progress timeout locks. Readiness is not persisted. Re-synchronization or storage failure
locks immediately.
The owner persists each issued generation before exporting a resume offer. The guest
commits its accepted-generation watermark only after native DTLS proves the original
peer identity; a forged pasted number cannot advance it. Generation numbers fence
packets from superseded connections, including browser-restart and manual ICE negotiation.
Do not send prior-generation pending input on a new channel.

## Connected-Peer Capability Boundary

All channel content remains untrusted after a valid DTLS handshake. The RTC decoder is
separate from the extension runtime dispatcher. Never forward a received object as a
runtime message or use its `type` to choose a browser, page, preference or storage method.

| Allowed wire types | Permitted bounded effect |
| --- | --- |
| `hello` | Check the selected connection transcript, role and expected handshake phase. |
| `sync.summary`, `sync.snapshot`, `sync.applied` | Compare/install only the expected validated current-session state during synchronization. |
| `ready` | Advance an expected handshake only after locally verified synchronization and fresh proof; never set arbitrary UI status. |
| `proposal`, `prepare`, `prepared`, `commit`, `commit_ack` | Apply the exact role/phase-checked pixel transaction below. |
| `ping`, `pong` | Maintain bounded current-session challenges and locally computed reachability. |
| `leave` | Terminate/clear this current session only. |
| `reject` | Fixed STALE_OPERATION for a recognized stale proposal, or STATE_MISMATCH for expected synchronization; no free-form display text or response to a reject. |

Every type has an exact schema in [peer-schemas.md](peer-schemas.md); all other
names/fields are rejected. In particular,
`pair.*`, `view.*`, `preferences.*`, storage commands, DOM selectors, HTML/code, navigation,
clipboard/permission actions and URL-fetch requests are not peer capabilities. Peer IDs
must match the current local context, never select a database name/key or another session.

A pure reducer emits only typed pixel deltas and fixed session/persistence effects.
Construct fresh validated records; never merge raw peer objects into configuration or
internal messages. Local status labels/errors come from local enums and readiness checks,
not peer strings. Local placement, selected color and permissions are unaffected by peers.

Validate bytes/rates before parsing, nested sizes before allocation, and role/phase/session
before any write. Recompute candidate pixels, hash and operation watermarks from the local
base plus validated changes; a supplied hash is never authority. Snapshots are limited to
one expected transfer per synchronization attempt, exactly 4,096 valid cells, with metadata
matched to retained transaction history. Initial revision 0 is the known white grid.
Unknown/invalid input applies none of its requested effects and immediately closes this
connection, locks drawing/palette, and shows a fixed protocol error with Retry and Leave.
Preserve confirmed state within the original recovery deadline; require explicit Retry,
with no automatic reconnection. Valid numbered duplicates are dropped without effects or
repeat responses; stale operation rejection is the narrowly defined safe exception.
No unbounded queue/work or unrelated-page effect is permitted.

## Proposals, Ordering, and Durable Commit

A cell update is `[cellIndex, paletteIndex]`. A `proposal` contains actor ID, actor-scoped
monotonic operation counter, random operation ID, and at most 128 cell updates. Preserve
cell order within a batch; later accepted changes win on the same cell. Each actor has
at most one outstanding proposal, and the sequencer has at most one revision in flight.

Bind proposals received over the guest channel to the guest actor; the peer cannot submit
owner-actor proposals. On the guest, an owner preparation attributed to the guest must
exactly match its outstanding local proposal, counter, operation ID and changes. Owner
preparations attributed to the owner may contain any valid canvas changes, but cannot
forge guest watermarks. Every prepare/commit/ack must match the one retained transaction
including its base, identity, computed hash and current phase. Unsolicited/future messages
fail before persistence.

The inviter's own strokes enter the same proposal-validation queue as the guest's.
The sequencer takes the next valid proposal in receipt order and assigns exactly
`committedRevision + 1`; no wall-clock timestamps decide conflicts.

| Step / message | Required durable action | User-visible result |
| --- | --- | --- |
| 1. `proposal` | Actor reserves its operation counter; transient preview is marked pending. | No delivery claim. |
| 2. `prepare` | Sequencer persists candidate snapshot, base revision/hash, new revision/hash, operation identity and watermarks, then sends them. | Still pending. |
| 3. `prepared` | Follower validates against its committed base, persists the same prepared snapshot, then acknowledges revision/hash. | Still pending. |
| 4. `commit` | Sequencer atomically persists COMMIT decision, new committed snapshot, operation digest and watermarks, then sends decision. | Sequencer still pending until peer ack. |
| 5. `commit_ack` | Follower atomically installs matching committed snapshot, then acknowledges. | Follower may confirm protocol commit after verifying local persistence and the expected owner decision. |
| 6. ack received | Sequencer verifies revision/hash and removes prepared/transient pending state. | Sequencer marks confirmed; next revision may begin. |

A matching ACK confirms that the peer acknowledged the expected operation, not that a
malicious peer really stored it. The durability sequence guarantees both copies only for
conforming peers. Never trust an ACK alone as authority for new content or a new revision.

Do not roll back a durable COMMIT just because its final acknowledgment was lost. The
follower may have confirmed work that the sequencer's UI still labels pending. Persistence
must complete before sending `prepared`, `commit`, `commit_ack`, or `sync.applied`.
Atomic records must include snapshot, commit decision, operation watermarks, and digest.

Stop-and-wait limits replica lag to one revision. Batches flush within 16 ms when idle,
subject to the one-revision limit. A guest proposal below its actor's committed watermark
may receive the defined STALE_OPERATION reject without canvas mutation or historical
payload comparison. At the watermark, compare the retained latest operation ID/digest:
an exact repeat is accepted as a no-effect result, without a new wire status or repeated
acknowledgment; altered content closes the connection. This rule applies even when the
same committed operation is wrapped in a fresh next message number. A duplicate retained
outstanding operation likewise produces no additional preparation, response or persistence.
New counters must exceed the watermark; gaps are allowed after discarded reservations
and do not mean skipped operations were accepted.
A duplicate outstanding prepared operation must match its retained digest. Exact retained
retransmissions are idempotent; no unbounded historical log is required.

## Recovery Rules

Drawing remains locked for the whole recovery, with both original selected connection keys.
Fingerprint continuity is a transport/session check, not human verification or trust in data.

### Surviving Channel: Quiescent Continuity Only

Automatic recovery on the same native channel is permitted only for an established
generation whose completed handshake, original pins, message-number windows and locally
validated confirmed state all remain intact. At entry to the lock there must be no sent
proposal awaiting a decision, retained preparation, unacknowledged commit, or other
unresolved transaction. Clear unsent gesture/transport input with a pending-work notice;
it is not a transaction to replay. A normal healthy in-flight commit remains allowed;
this restriction applies when liveness loss has actually entered recovery.

Keep the same session, generation, native channel and increasing message numbers. The
completed handshake's synchronization provenance remains valid for this quiescent state;
do not resend hello, summary, snapshot, applied or ready. Send a new ping during the current
recovery attempt. Only its matching unexpired pong, together with the intact state above,
may restore Connected and renew established-contact retention. A response to a pre-lock
challenge cannot unlock or renew retention. Recheck the site/view lease before local input.
Do not infer continuity from a heartbeat alone if the retained state/provenance is missing.

Keep this automatic attempt within the existing 30-second budget. If the entry conditions
are absent, a valid transaction arrives across the lock boundary, or the attempt expires,
abandon this fast path, close the old channel and offer explicit manual resume. A schema/
context-valid proposal or prepare racing with this lock applies no pixels and triggers
ordinary manual recovery, not an invented malformed-peer accusation. Schema, role,
correlation and limit violations retain the immediate protocol-error/Retry policy.
Never queue that raced input as an offline stroke. Lost sequence context likewise requires
replacement. Native channel closure always ends the fast path. Closing for replacement
is not Leave: send no leave notice and keep only permitted recovery records until their
existing deadline, rather than ending membership or starting a new retention window.

### Replacement Generation: Full State Reconciliation

Unresolved transactions or lost continuity require a fresh manual offer/reply exchange,
even if the previous network path is reachable. The owner persists a newer generation;
both reuse the original certificates. The new channel starts its own message sequences
at one and performs hello and the full synchronization exactly once. Retained durable
transaction history, not new message numbers, prevents duplicate pixels.
Compare committed and prepared summaries before discarding anything:

- Same committed revision/hash: keep it; discard only prepared-only work if neither
  participant has a corresponding durable COMMIT.
- Owner committed revision is exactly one ahead of the guest: the guest may advance only
  if it matches its retained prepared revision, base, validated changes, locally computed
  hash and actor watermarks. Install that expected owner decision on the guest.
- Guest claims a commit ahead of the owner's durable record: report STATE_MISMATCH and
  remain locked, even if it matches an owner-prepared snapshot. A guest claim cannot
  promote the owner's preparation into COMMIT. Loss/corruption of the owner's durable
  history is outside automatic recovery; do not infer commit authority from a remote hash.
- Same revision with different hashes, a jump larger than one, mismatched operation history,
  or a missing required prepared record: report `STATE_MISMATCH` and remain locked.
- Transfer the winning snapshot, persist it on both, exchange `sync.applied` and fresh
  readiness proofs, and only then clear covered state and unlock.
- Report discarded prepared/volatile work. A retained commit may become confirmed during
  recovery even if the initiating user previously saw it as pending.

Hashes compare content; they do not prove honest peer storage or confer commit authority.
Convergence/remote durability claims assume protocol-compliant peers. A malicious peer may
paint valid pixels, lie, withhold or end its session, but it cannot escape the capability
boundary above. Preserve locally committed state on disagreement and fail closed.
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
| Peer frame | 16 KiB UTF-8; close/lock before JSON parse on excess |
| Structure | Depth 5 containers, 2,048 tokens, 12 properties/object; exact fields and duplicate-key rejection |
| Inbound queue | 32 frames / 512 KiB; overflow closes/locks |
| Receive deduplication | 64 recent numbered canonical digests; older valid repeats drop without effects |
| Batch | 128 cell updates |
| In-flight state | One proposal per actor; one prepared revision globally |
| Volatile pending input | 512 cells per actor; never retained as offline work |
| Drawing admission | 256 cell changes/second/actor, burst 512 |
| Message admission | 500 messages/second/peer, burst 1,000 |
| Data-channel bufferedAmount | Pause new drawing at 64 KiB; resume below 16 KiB only if still ready |
| Unacknowledged commit progress | After two seconds without progress, lock; unresolved work requires manual replacement/reconciliation |

Incoming malformed, extra-field, size, queue or rate violations immediately close/lock
under [peer-schemas.md](peer-schemas.md#bounded-decoder-and-processing), preserving confirmed
work until its original recovery deadline; recovery requires explicit Retry. Send no
per-frame invalid/flood error responses. Valid duplicates cannot renew readiness or retention.
Local outgoing backpressure instead stops/pauses the current gesture with a pending/overload
explanation; resume only below the low watermark and with fresh readiness. Local buffer
pressure alone does not disconnect a peer. Never claim rejected cells were delivered or
grow an unbounded application queue.
On disconnection, clear unsent transport/gesture buffers; never replay an offline stroke.
Offer/reply preparation and active connection work follow the separate bounded stages
in the plan; human code handoff is not an automatic networking retry. Existing paths may
recover quiescent retained state within 30 seconds under the continuity rule above, except
after a protocol error, which requires explicit Retry. A replacement connection, unresolved
transaction or lost sequence state requires the manual resume
exchange in [manual-pairing.md](manual-pairing.md). Never send new SDP via STUN.
An explicit `leave` is a best-effort authenticated peer message. Close RTC and clear
local canvas, certificate/session material and pending codes regardless of delivery
success. There is no remote revocation endpoint. The other peer locks when proof expires
and deletes at its own deadline or next activation if it could not receive Leave.
