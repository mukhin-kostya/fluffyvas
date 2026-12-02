# Service Protocol v2: Exact WSS Contract

Normative for the planned implementation. No server is deployed by this document.
Sources of authority: [spec](../spec.md), [data model](../data-model.md) and
[constitution](../../../.specify/memory/constitution.md), in that order beneath constitution.

## Transport and bounds

Production has one build-configured WSS origin and path `/v2/socket`, normal TLS
validation, no query/fragment, bearer subprotocol, cookie or application HTTP command.
Data/preparation subprotocol is fixed `fluffyvas.v2`; the reserved termination-only
subprotocol is `fluffyvas.v2.control`. Neither carries a secret. Browser-facing origin checks
are supplementary; a native client can forge Origin and still needs room credentials.

UTF-8 text JSON only, <=16384 bytes per complete message; reject binary, bad UTF-8,
compression and oversized fragmented messages before application parsing. Configure ws
maxPayload=16384, perMessageDeflate=false, skipUTF8Validation=false, maxFragments=16,
maxBufferedChunks=32 and maxPendingAutoPongs=8. Authenticate within5s of upgrade.
ws8.23.1 supports the last option but @types/ws8.18.2 omits it: use a named narrow
`ServerOptions & {maxPendingAutoPongs:8}` type, not any or an unverified global declaration,
and test the actual transport bound. Other options stay checked by published typings.

All objects have exactly their listed own fields. Reject unknown types, extra/duplicate
or prototype keys, coercion, unsafe numeric tokens and depth>8. Bound parsing to8192
lexical tokens/2048 values,24 keys/object and128 items/array. Ordinary strings <=256 UTF-8
bytes; the two named pixel fields are exactly4096 ASCII digits0–7. No arbitrary object
maps, executable values or remote URLs are accepted.

| Primitive | Exact form |
| --- | --- |
| Id | Canonical unpadded base64url16 bytes,22 characters; random except the derived room locator |
| InvitationCode | Exactly6 ASCII characters A–Z/0–9 |
| Token | Canonical unpadded base64url32 random bytes,43 characters |
| Hash |64 lowercase hexadecimal characters, SHA-256 |
| U53 / Positive | Integer0..9007199254740991 / same excluding0; no fractional/exponent tokens or wrap |
| Wall | Positive UTC epoch milliseconds |
| Pixels |4096 digits0–7, row-major64x64 |
| Cell / Cells | Tuple[index U53 0..4095,color U53 0..7]; array1..128, unique ascending indices |
| Checkpoint | Exact {revision:U53,hash:Hash} |
| GridState | Exact {revision:U53,hash:Hash,pixels:Pixels} |
| Connections | Exact {creator:Id,partner:Id}; both current authenticated socket IDs |

Hash domains use UTF-8 of compact JSON arrays after strict normalization: grid hash is
SHA256([2,"grid",roomId,revision,pixels]); operationDigest is
SHA256([2,"operation",roomId,memberId,counter,operationId,cells]). These arrays are the
canonical preimage, not JavaScript source. No object-property ordering is involved.
Prepare semantic request hash covers [2,"prepare",requestId,installationId,memberId,
ownerTokenHash,invitationHash]. The creator's selected request hash covers
[2,"create",roomId,requestId,installationId,memberId,ownerTokenHash,invitationHash]. The
guest's covers [2,"join",roomId,requestId,installationId,memberId,tokenHash,invitationHash].
Connection attempts are excluded from semantic hashes; raw Token hashing means SHA256
of its decoded32 bytes. An end request is idempotent by terminal room state; its requestId
correlates the local intent and does not authorize new room creation.

Invitation display format is exactly6 uppercase ASCII letters/digits (InvitationCode).
Pasted input cap256 UTF-8 bytes; trim outer ASCII space/tab/CR/LF only, require6 ASCII
letters/digits, and normalize lowercase to uppercase. Generation uses cryptographic bytes
with rejection sampling (accept bytes below252, map modulo36) without modulo bias.
invitationHash=SHA256 of compact JSON `[2,"invitation",code]`; roomId is canonical base64url
of its first16 bytes. It is a public locator, not a member credential. Before issuing a
grant, reject a locator already held by a room, prepare record or end marker, with
INVITATION_UNAVAILABLE and no effects; a new Create action samples another code.
The code expires300000ms after room creation, is consumed on first eligible join and is
not renewed by reads/copy/resume. Established member Tokens remain independently random.
Never put codes in a URL, DOM outside the trusted popup, logs or error text.

Each create.prepare and initial room.join, including a rejected collision/guess or
selected-join repeat, consumes one service-wide token (burst16, refill1/second) before admission. Reconnecting/distributed
sources cannot reset that budget. Exact frame duplicates use cached replies without an
extra charge. Return correlated RATE_LIMITED, close only that unadmitted socket and leave
room state untouched on exhaustion. Preparation shares this budget because collision errors must not become an unlimited
code-existence oracle. Existing per-source opening budgets still apply.
Resume, drawing and control Leave have independent existing budgets. This bounds online
guessing of a lower-entropy bearer code; it does not establish human identity.

## Envelope, opening and numbering

Every frame is exactly `{v,type,roomId,connectionId,messageNo,replyTo,payload}`. v=2;
roomId is Id or null on create.prepare; connectionId is null on the client's first frame,
then a server-issued Id bound to that native socket; messageNo is Positive contiguous
from1 independently in each direction. Requests/events have replyTo=null; a response
has Positive replyTo referencing its request. Binding changes never reset numbers.

Opening variants are ONLY create.prepare, create.commit, room.join, room.resume and
room.end. No room data is sent before successful authority checks. A prepare socket
returns one grant then closes; commit always opens a NEW socket with new numbering.
Data socket attempts increment a persisted member connectionAttempt. A repeated attempt
on another native socket cannot bind twice. room.end uses a separate control namespace,
never advances data attempts, acquires presence or replaces the member's data socket.

Retain64 recent digests/16 responses within64KiB per direction/socket. Exact numbered
repeats join/replay the original result; altered retained repeats are violations. Older
unretained numbers are discarded without effects or fake historical results. At most16
in-flight requests with one control slot; <=32 queued frames/512KiB including active work.
Closing clears queues/caches and fences callbacks. Loss reports OUTCOME_UNKNOWN, never
silently creates a new operation under a new number.

## Named structures

Grant is exactly `{v,purpose,generation,roomId,requestId,installationId,memberId,ownerTokenHash,
invitationHash,issuedAt,notAfter,mac}`: v=2, purpose="create", five Ids, two Hashes,
Wall issuedAt, notAfter=issuedAt+30000, Token mac. generation is the current process's
cryptographically random GrantEpoch.generation, never restored from storage. HMAC-SHA256
under the server-only 32-byte key covers compact JSON array
[2,"create",generation,roomId,requestId,installationId,memberId,ownerTokenHash,invitationHash,issuedAt,notAfter].
Constant-time decoded hash/MAC comparisons; never ship the HMAC key in the extension.
Whenever a grant would authorize missing-room creation or pre-commit termination,
require its signed generation to equal the current process generation as well as a
valid MAC and original expiry. Reject old generations with ATTEMPT_SUPERSEDED without
creating a room/end marker, re-signing the grant or refreshing its deadline.

Generate the epoch before accepting traffic even with an empty database and unchanged
signing key. Maintain its process-wide wall-clock high-water mark independently of room
rows; a detected regression latches CLOCK_UNSAFE, revokes readiness and blocks serving
or new effects until restart with a maintained host clock. Correcting the clock in the
same process does not clear the latch. A new process always has a new generation.
This is not permission to reset existing room expiry or restore persisted readiness.

Operation is exactly `{counter:Positive,operationId:Id,operationDigest:Hash,cells:Cells}`.
Receipt is exactly `{counter:Positive,operationId:Id,operationDigest:Hash,revision:Positive,
hash:Hash,cells:Cells|null}`. Cells are present only for an unconfirmed accepted revision.

RoomView is exactly `{phase,creatorId,partnerId,head,confirmed,creatorReceipt,partnerReceipt,
invitationRemainingMs,pairingRemainingMs,recoveryRemainingMs,retryRequired}`: phase is
waiting/synchronizing/reconnecting/error; creatorId:Id, partnerId:Id|null; head/confirmed:
GridState; receipts:Receipt|null; invitation remaining is U53<=300000, recovery<=600000, pairing<=30000;
retryRequired:Boolean for the authenticated recipient. No raw invitation/member secret.

Error is one literal: INVALID_INPUT, INVITATION_UNAVAILABLE, SELF_JOIN, ALREADY_ACTIVE,
ATTEMPT_SUPERSEDED, ROOM_UNAVAILABLE, PROTOCOL_VIOLATION, STATE_MISMATCH, RATE_LIMITED,
CAPACITY_REACHED, STORAGE_FAILED, SERVICE_UNAVAILABLE, TIMEOUT, OUTCOME_UNKNOWN, CLOCK_UNSAFE.
Unknown errors never echo exceptions. Invalid/expired/consumed/unavailable invitations
share a safe unavailable outcome rather than reveal membership or drawing information.

## Client -> service registry

Payloads below are exact. Role is derived from successful authentication, not caller input.

| Type | Phase / authority | Payload |
| --- | --- | --- |
| create.prepare | Opening, explicit create intent | {requestId:Id,installationId:Id,memberId:Id,ownerTokenHash:Hash,invitationHash:Hash} |
| create.commit | Opening, original unexpired current-generation Grant | {grant:Grant,memberToken:Token,connectionAttempt:Positive} |
| room.join | Opening, unused invitation or exact selected-join repeat | {requestId:Id,installationId:Id,memberId:Id,memberToken:Token,invitationSecret:InvitationCode,connectionAttempt:Positive} |
| room.resume | Opening, existing selected member | {memberId:Id,memberToken:Token,connectionAttempt:Positive,retryConsent:Boolean} |
| room.end | Opening CONTROL only | {requestId:Id,memberId:Id,memberToken:Token,creationGrant:Grant\|null} |
| sync.request | Bound current data member | {} |
| sync.applied | Bound current data member | {checkpoint:Checkpoint} |
| draw.propose | Bound current ready member, or duplicate resolution | Operation |
| presence.request | Bound current data member | {nonce:Id} |
| presence.answer | Bound current data member, one fresh issued round | {roundId:Id,nonce:Id,prefix:Checkpoint} |

For create.prepare roomId=null; all other requests carry the selected roomId. On commit,
require grant.roomId=envelope roomId and SHA256(raw decoded memberToken)=ownerTokenHash.
On a selected-guest repeat, FIRST authenticate its stored member token/request binding,
even after invitationHash was cleared. Otherwise, a new join requires
hashInvitation(invitationSecret)=stored invitationHash, distinct installation/member and a free
partner slot. In the same transaction bind guest token hash, semantic
request digest,30s pairing deadline and lastAttempt; remove invitationHash. A selected
repeat authenticates the same member token/request binding without reopening invitation
admission. New sockets still need a larger connectionAttempt. On resume require exact
member-token hash and existing unexpired state; retryConsent clears only that member's
stored retry barrier. Never initialize missing rooms on join/resume.

## Service -> client registry

| Type | replyTo | Exact payload |
| --- | --- | --- |
| create.prepared | prepare | {grant:Grant} |
| room.opened | commit/join/resume | {memberId:Id,role:creator-or-partner,connectionAttempt:Positive,view:RoomView} |
| room.snapshot | sync.request | {view:RoomView} |
| canvas.accepted | draw.propose | {counter:Positive,operationId:Id,operationDigest:Hash,revision:Positive,hash:Hash,shared:Boolean} |
| canvas.obsolete | old draw.propose | {counter:Positive,lastCounter:Positive}; counter<lastCounter, no historical acceptance claim |
| canvas.patch | null | {base:Checkpoint,head:Checkpoint,memberId:Id,operation:Operation} |
| canvas.confirmed | null | {checkpoint:Checkpoint} |
| presence.challenge | null | {roundId:Id,nonce:Id,prefix:Checkpoint,connections:Connections,remainingMs:Positive<=5000} |
| presence.result | presence.request | {nonce:Id,ready:Boolean,roundId:Id\|null,prefix:Checkpoint\|null,connections:Connections\|null,validForMs:U53<=5000,recoveryRemainingMs:U53<=600000,code:Error\|null} |
| room.state | null | {state:waiting-or-synchronizing-or-reconnecting-or-error,code:Error\|null,invitationRemainingMs:U53<=300000,recoveryRemainingMs:U53<=600000} |
| room.ended | end or null notification | {outcome:deleted-or-already-ended} |
| ack | sync.applied/presence.answer | {requestType:sync.applied-or-presence.answer} |
| error | request or null fatal | {code:Error} |

Literal choices written with hyphens/or above represent finite string unions, not open
strings. Positive presence requires non-null round/prefix/connections, validForMs>0,
code=null; negative requires those three null and validForMs=0. A room.state or snapshot
never independently unlocks input. A notification cannot be treated as a correlated result.

## Creation, cancellation and scoped idempotency

1. Locally reserve one create intent and generate owner token/invitation secret before I/O.
2. Prepare returns the same grant/locator/deadline for the same cached semantic request
   only within its original process generation; changed fields with the same retained
   requestId fail. A cache entry from an earlier generation returns ATTEMPT_SUPERSEDED,
   retaining its original expiry without replacement or re-signing. No room is created
   by preparation.
3. Persist locator/grant, increment/persist attempt, then commit on a fresh socket within
   the ORIGINAL30s grant deadline. Require matching retained prepare metadata and set
   its committed marker atomically with insertion. An already-consumed marker plus a
   missing room, or missing prepare metadata, cannot initialize a blank replacement.
   Room creation starts its fixed600s invitation lifetime.
4. Lost commit response: resume saved locator/token to discover the authoritative outcome.
   No room plus expired or old-generation grant requires explicit fresh creation with
   a new requestId; no automatic prepare loop. A committed room still resumes with its
   independent member token after service restart; no current grant is needed for resume.
5. A pre-commit owner end validates its original grant/token and persists EndRecord before
   acknowledgement. Delayed commit sees terminal state. End markers survive remaining
   valid grants; after marker GC, same-process replay is barred by expiry/the latched
   clock guard and cross-process replay by the signed generation, even if the database
   is empty, the signing key unchanged and the new process clock rolled back.
6. An unselected guest has no termination authority. Cancel locally fences its intent;
   a late server admission can only be provisional and cannot receive a fresh post-admission
   answer from that cancelled epoch. It expires under the30s initial pairing deadline.
7. Preparation after cache GC never reuses an old locator. This is not unbounded global
   exactly-once storage: honest clients never repeat expired unknown creation intents.

## Revision ordering and confirmation

One serial reducer per room and synchronous atomic SQLite transaction decide admission,
member replacement, drawing and termination. No await while a transaction is open;
recheck terminal/expiry/current connection/readiness after pre-validation before mutation.

New drawing requires next member counter and no prior unconfirmed submission for that
member. Apply cells to current head, increment revision and persist its receipt before
acceptance/patch output. Stop-and-wait until SHARED confirmation leaves <=2 unconfirmed
accepted revisions globally. Unsent local input may accumulate only within512 total cells.

An exact retained counter/id/digest repeat returns its stored outcome, even while drawing
is otherwise locked, with no new effect or lease renewal. A changed retained repeat is
fatal. Lower counters outside the retained receipt are harmless old delivery: answer
canvas.obsolete without reapplying, inventing acceptance or disconnecting a valid duplicate.
Counter gaps and unsafe overflow fail closed.

Clients apply patches only against their exact current accepted checkpoint, recompute
digests, then acknowledge applied state. Service validates against current/confirmed or
the two receipt checkpoints. Older acknowledgements cannot regress state or renew proof.
The common minimum applied revision advances confirmed state; fold pending cells into
its grid in revision order and clear those receipt cell payloads. Shared confirmation
means both applied; an acceptance response alone never means partner delivery.

On restart or a gap, send the current head, confirmed base and bounded receipts. Preserve
accepted-but-not-yet-confirmed edits; do not rollback to the old confirmed grid. Unknown
submitted edits are resolved from durable watermarks before any new counter. Work proven
not accepted is discarded with notice; it does not become an offline replay queue.

## Presence and recovery

Every2s each client issues at most one nonce-correlated presence.request, recording its
local issuance time. The service maintains one in-flight paired round plus one last-
completed lease/checkpoint. Renewal starts at2s while the prior lease remains valid;
starting/incompletely answering a new round does not revoke it. Loss/replacement/errors do.
Each round has a confirmed-prefix
checkpoint, both CURRENT socket IDs, random nonce, issuance and issuance+5000 deadline.
It starts only after both have applied synchronized room state and neither has a retry
barrier. Both selected sockets must freshly answer the same challenge before expiry.

Process incoming frames serially; validate the pinned checkpoint against ordered applied
state on receipt and retain that one proof checkpoint while answering. Newer edits do
not invalidate a proven older confirmed prefix. On round completion persist mutual
contact=round issuance and recoveryUntil=issuance+600000, never response arrival. Exact
repeats cannot complete a second round or extend retention.

Complete pending presence requests with remaining time from the same paired deadline.
The client verifies request nonce, native socket and own connection ID, then expires its
lease at LOCAL REQUEST ISSUANCE+validForMs, capped5s. Returning views conservatively
re-anchor worker proof to their own read issuance. Unsolicited events cannot renew proof.
A lone client/service ping, stale answer, transport pong or snapshot is insufficient.

Known loss/replacement invalidates proof immediately. Sleep, timers delayed beyond
expiry, clock rollback and cold restart stay locked before editing. One automatic
recovery owner uses attempts at0,1,3,7,15 seconds with total30s budget, then explicit Retry;
no overlapping retries or new invitations. Admission/protocol/state errors require manual
Retry immediately. All attempts retain the original recovery deadline.

## Leave, errors and pressure

Local Leave fences epochs and views synchronously, clears durable session/pending/output
material, and closes the main data socket. One reserved control socket may hold copied
credentials only for its <=5s termination attempt; erase that closure/buffer afterward.
Only a selected member token, or a valid owner grant before commit, can terminate.
Authenticate a live/ended room against its selected member ID/token hash FIRST; an optional
old creation grant does not invalidate that authority merely because its expiry passed
or its process generation changed. Only the missing-room pre-commit branch requires a
currently valid, current-generation matching owner grant.
Control shares the room reducer but never waits for drawing acknowledgements or gains
presence. Delete live room state before acknowledging; notify the other member without
waiting for agreement. Offline failure leaves remote cleanup to the existing deadline.

Invalid authenticated protocol closes the offender, locks both participants with manual
retry barriers and leaves confirmed work only under the unchanged expiry. Outsider or
wrong-origin failures cannot mutate a healthy room. Invalid server frames lock the local
client and require Retry. Local outgoing pressure pauses drawing at64KiB, resumes below
16KiB and fails visibly after2s without progress; queues are bounded, never silently lost.
Reserve capacity for control; no data is sent after closure. Error logs contain enums only.

[Deployment bounds](deployment.md) and [migration/validation](migration-validation.md)
complete this contract; changing a bound requires updating its single canonical source.

### Terminal queue handling

After logical room deletion, discard queued duplicates of already transmitted server
message numbers and replace each still-unsent numbered content frame with a fixed
unsolicited room.ended notification at that same number. Flush only these bounded
terminal frames ahead of graceful close, within the existing absolute output cap. Never
change a previously transmitted numbered frame's digest or leave an invisible gap.
Control first-frame dispatch uses its separate global budget, independent of ordinary
message exhaustion. Deletion acknowledgement still follows the SQLite commit.

Implementation clarification (T075): `PARTNER_UNAVAILABLE` is a finite error/status code. On a live authenticated service connection it means the other selected member currently has no usable connection; it does not assert why that participant disconnected. Negative presence results preserve this known absence until a new synchronization/readiness result supersedes it. Service reachability failures use their own code; unknown causes remain unknown. Superseded transport feedback clears on authoritative recovery/termination; current rejected-input feedback remains until the next intent or terminal clearing.
