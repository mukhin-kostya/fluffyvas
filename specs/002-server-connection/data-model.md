# Data Model: Server Connection

Governing documents: [spec](spec.md), [constitution v4.0.0](../../.specify/memory/constitution.md).
All records have closed schemas: every named field is required, including explicit nulls;
unknown keys, unsafe numbers and inconsistent cross-field values fail before use.
Wire primitives and hashes are defined in [service protocol](contracts/service-protocol.md).

## 1. Current room record

One SQLite `rooms` row `{roomId: Id, body: RoomRecord}` per room, maximum32KiB body.
No arbitrary table names/keys from a client; all SQL identifiers/statements are app-fixed.

| RoomRecord field | Constraint / meaning |
| --- | --- |
| v | Literal2 |
| roomId | Server-generated Id; equals row key |
| phase | waiting, pairing or established |
| createdAt | Wall timestamp of atomic creation commit |
| invitationExpiresAt | Exactly createdAt+300000 for new rooms; never extended |
| invitationHash | Hash while waiting; null after selection/termination |
| grantNotAfter | Original creation grant's absolute expiry |
| creator | Member |
| partner | null while waiting, otherwise selected Member |
| joinDeadline | null while waiting; admittedAt+30000 while pairing; null when established |
| lastMutualAt | null before first completed paired proof; otherwise its issuance timestamp |
| recoveryUntil | null before mutual proof; otherwise lastMutualAt+600000 |
| head | GridState: latest durably accepted drawing |
| confirmed | GridState: greatest revision both members acknowledged applying |
| lastSeenWall | Nondecreasing last observed server wall time |

`GridState={revision: U53,hash: Hash,pixels: Pixels}`. Both grids belong to the current
transaction, not drawing history. Initially both are white at revision0. Require
0<=head.revision-confirmed.revision<=2. Applying the ordered pending receipt cells to
confirmed must reproduce head exactly, including its canonical digest. Delete pending
cell payloads when their revisions become confirmed; keep only the last identity receipt.

### Member

Exact `{memberId,installationId,tokenHash,requestId,requestHash,lastAttempt,lastCounter,
lastReceipt,retryRequired}`. IDs are Id; hashes are Hash; lastAttempt is Positive;
lastCounter is U53; retryRequired is Boolean. Creator/partner roles derive from the slot,
never a caller's claim. Members have distinct member IDs, installation IDs and token hashes.
`requestId/requestHash` bind the selected create/join semantic intent across socket attempts.
An installation ID is a routing/self-join check, not authentication or proof of a person.

`lastReceipt` is null iff lastCounter=0; otherwise exact
`{counter,operationId,operationDigest,revision,hash,cells}` with Positive counter/revision,
Id operationId, Hash digests and `cells: Cells|null`. It equals that member's lastCounter.
Cells are required while revision>confirmed.revision and null after confirmation.
At most one unconfirmed receipt per member; its next counter cannot be accepted until
that receipt is confirmed. The two unconfirmed revision numbers are distinct and contiguous.

### Lifecycle and authority

- Missing -> waiting only on an authenticated, unexpired creation grant commit.
- waiting deadline is invitationExpiresAt. Atomic guest selection consumes the invitation
  and enters pairing with a separate30s deadline, even if selection is near invite expiry.
- pairing -> established only after both apply the head and complete a new paired round.
- established survives ordinary restart with its original recoveryUntil. No restart,
  duplicate, lone heartbeat, preparation or Retry renews it.
- Only a fresh paired round sets lastMutualAt=round.issuedAt and recoveryUntil=+600000.
- Leave/expiry -> terminal: remove the room, both access hashes, both grids, pending cells
  and socket/application caches. No resume/join/old grant may initialize missing state.
- Protocol violations from a selected current member set both members' retryRequired
  before allowing new participation; each local explicit Retry clears its own barrier
  through an authenticated replacement. Unauthenticated outsiders cannot set barriers.

## 2. Admission and terminal metadata

| Record | Exact fields | Lifetime / bounds |
| --- | --- | --- |
| PrepareRecord | requestId:Id, requestHash:Hash, grant:Grant, expiresAt:Wall, committed:Boolean | One per prepared intent; expiresAt=grant.issuedAt+600000; actual metadata plus reserved terminal slots <=256 |
| EndRecord | roomId:Id, creatorId:Id, partnerId:Id\|null, creatorTokenHash:Hash, partnerTokenHash:Hash\|null, endedAt:Wall, rejectUntil:Wall | rejectUntil=endedAt+600000; no pixels/raw tokens; shares the256-slot budget |

Grant is the exact signed creation structure in the wire contract, including its signed
process generation and a 30-second not-after. PrepareRecord holds no raw member/invitation secret.
committed starts false and becomes true in the SAME transaction that inserts the room.
If that row later disappears, a true marker cannot initialize a replacement room. Missing
prepare metadata also denies commit; a signed grant alone is insufficient. The marker
retains the original bounded metadata expiry; it is not drawing history.
An exact prepare cache repeat in its issuing generation does not change its locator or
deadlines. An older-generation cache entry returns ATTEMPT_SUPERSEDED and is not re-signed,
replaced or extended. Release its uncommitted room/end reservations at boot, retaining
bounded metadata until original expiry; a live room keeps its own reservation.
After cache GC a new prepare requires a newly issued grant; a six-character code may
eventually be sampled again and reuse its derived locator. Old grants are expired or
belong to an obsolete process generation, and old member tokens never authorize a new
room membership. Never evict unexpired protection
metadata to admit new work. At capacity reject admission, retaining control/deletion capacity.

An owner with its valid current-generation original grant/token can end before commit:
atomically install EndRecord, so delayed commit cannot recreate it. Existing-member termination uses token
hashes; repeated termination authenticated by EndRecord returns already-ended without
resurrecting or refreshing metadata. An unselected guest cannot terminate a creator's room.
A lost/cancelled guest join that later reaches admission remains provisional and cannot
complete a post-admission fresh round; its pairing deadline bounds cleanup to30s.

## 3. Volatile process state

`GrantEpoch={generation:Id,lastSeenWall:Wall,clockUnsafe:Boolean}` is one process-global
record, independent of room rows. Generate generation from fresh cryptographic randomness
before listening on every process start; never persist, restore or accept an earlier
generation for grant authorization. clockUnsafe starts false; lastSeenWall starts at
current maintained wall time,
advances monotonically and is checked before every effect/read and on the expiry sweep,
including with no room rows. A detected regression sets clockUnsafe=true permanently for
that process, invalidates readiness and blocks serving/new effects until restart with a
maintained clock; clock correction alone cannot unlatch it. Clear the record on process exit.
The original signing key may remain unchanged: the signed generation check prevents old
grants from authorizing missing-room creation after restart even with all metadata gone
and wall time rolled back. Existing membership tokens are independent of this epoch.

Never persist presence as ready. Each selected member has at most one current data socket,
its random connectionId, directional number window, applied checkpoint and one pending
proof request. A replacement's connectionAttempt must exceed durable lastAttempt; update
it atomically before binding and fence all old socket/message/close callbacks.

One in-flight paired round per room contains `{roundId,nonce,issuedAt,expiresAt,prefix,connections,
answered}`: Id roundId/nonce, expiresAt=issuedAt+5000, immutable confirmed checkpoint,
creator/partner connectionIds, and two Boolean answers. Separately retain ONE last-completed
lease/checkpoint with its original issuance/expiry and connections. Start renewal at2s
while that completed lease remains valid; an incomplete renewal cannot revoke it.
A completed proof remains valid
only for those current connections until the original deadline. New revisions do not
invalidate its already confirmed prefix. Restart clears rounds, applied watermarks and
all local readiness; both must synchronize and prove presence again.

Per-socket recent windows retain64 frame digests and16 bounded response envelopes within
64KiB, max16 admitted requests with a control slot. Application queues cap32 frames/512KiB.
Room/global authority checks precede effects, and are rechecked inside each write transaction.

## 4. Local installation state

Upgrade IndexedDB `fluffyvas-v1` to version2, retaining its fixed `records` store. New
fixed keys: `installation`, `migration`, `admissionLimits`, `pendingAdmission`, `member`,
`ended`. Preferences stay in trusted chrome.storage.local `preferences`, unchanged.
All local objects below are exact; v=2 where named. No caller-selected key/database.

| Key / named record | Exact fields and types |
| --- | --- |
| installation | {v:2,id:Id}; local non-auth identity, retained until removal |
| migration | {version:2,complete:true}; written only after atomic legacy purge |
| admissionLimits | {v:2,lastSeenWall:Wall,generationStarts:Wall[0..3],invalidJoins:Wall[0..5]} |
| pendingAdmission | PendingAdmission or null |
| member | MemberRecord or null |
| ended | {v:2,entries:EndEntry[0..128]} |

Window timestamps are nondecreasing, no later than lastSeenWall and pruned at age>=60000ms.
Create starts and invalid joins have independent rolling60s counts. Popup/worker restarts
cannot reset them. Unsafe state/clock imposes one bounded60s wait, without content data.
Installation/migration metadata is non-content configuration; no room authority lives there.

PendingAdmission is exactly `{v,kind,requestId,installationId,memberId,memberToken,
invitationSecret,invitationHash,roomId,grant,createdAtWall,attemptStartedAtWall,
workDeadlineWall,safeExpiryWall,lastSeenWall,lastAttempt}`:
- v=2; kind=create/join; IDs are Id; memberToken:Token; invitationHash:Hash;
- invitationSecret:InvitationCode for create, null for join; roomId:Id|null; grant:Grant|null;
- all named Wall fields use Wall, lastAttempt:U53 (0 before the first data socket);
- workDeadlineWall=min(attemptStartedAtWall+30000,safeExpiryWall);
- New pending safeExpiryWall<=createdAtWall+300000, never renewed by Retry/read; deadline uncertainty
  may shorten local safety. Expired work stops/requires explicit Retry but does not erase
  still-valid authority needed to reconcile an unknown service outcome;
- a retried work attempt changes only attemptStartedAtWall/workDeadlineWall and socket
  attempt counters, not the semantic intent or its safe retention deadline;
- create starts with roomId/grant null; save returned locator/grant before committing.
  Join has its parsed locator and grant=null. Its pasted invitation secret is transient,
  held only for first dispatch/its <=30s work, never persisted in this journal. Unknown
  joins reconcile using the saved candidate member token; if not selected, fresh joining
  requires explicit pasted invitation again rather than an offline replay queue.

Promote PendingAdmission to MemberRecord durably after authenticated room.opened and
BEFORE sending any sync.applied or presence.answer. Therefore cancelled/unknown candidates
cannot silently establish mutual readiness without retained selected-member authority.

MemberRecord is exactly `{v,roomId,memberId,installationId,role,memberToken,lastAttempt,
lastCounter,lastReceipt,outstanding,safeExpiryWall,lastSeenWall,retryRequired,
invitationSecret,invitationExpiresAt,head,confirmed}`:
- v=2; IDs:Id; role=creator/partner; memberToken:Token; lastAttempt:Positive;
- lastCounter:U53, lastReceipt:Receipt|null; retryRequired:Boolean;
- safeExpiryWall/lastSeenWall:Wall; head/confirmed:GridState;
- only fresh correlated mutual proof may advance safeExpiryWall in an established
  room, using its conservative remaining service lifetime; reads/retries do not renew it;
- invitationSecret:InvitationCode|null and invitationExpiresAt:Wall|null are both non-null only
  for a still-unconsumed creator invitation; once consumed/ended clear them and output;
- outstanding:null or exact `{counter:Positive,operationId:Id,operationDigest:Hash,
  cells:Cells,acceptedRevision:Positive|null}`. At most128 submitted cells. Before
  acceptance counter=lastCounter+1; after observed acceptance lastCounter=counter and
  acceptedRevision is non-null. Next proposal waits for shared confirmation and clearing.

EndEntry is exactly `{roomId:Id,localEndedAt:Wall,rejectUntil:Wall,deletion}` where deletion
is local-only/acknowledged/failed, rejectUntil=localEndedAt+600000. Retries can update the
outcome but not extend the original deadline. These entries contain no pixels or tokens. Normal admission reserves space for its terminal marker. If optional local content/terminal metadata is corrupt, fixed-key content purge must still complete; do not upload unvalidated authority or evict unexpired protection metadata to admit new work. A corrupt full marker set cannot retain pixels/tokens merely because no additional marker fits.

Member tokens, creator invitation output and current caches stay in private IDB only,
never preferences/URLs/page DOM/logs/backups. Persisted state does not grant readiness.
Local expiry uses conservative correlated service remaining lifetimes plus monotonic
elapsed time; across restart use maintained wall time and fail closed on rollback/unsafe
records. Service expiry is authoritative. Near-boundary uncertain local access locks
with an explicit expiry explanation rather than extending the service's lifetime.

## 5. Storage, clocks and erasure

One process/database owner; BEGIN IMMEDIATE / bound statements / COMMIT, with no await
inside a transaction. Roll back on failure. Disk busy timeout2s; no success response until
commit. Verify DELETE journal, EXTRA synchronization, secure_delete=ON, temp_store=MEMORY,
defensive mode and disabled extension loading. No WAL, FTS, backup/session-change APIs,
snapshots or automatic archives.16MiB database page cap and8 room rows bound disk growth.

Sweep expiry every1s while healthy and before every admission/message/response. On boot,
recover a hot journal, validate bounded records, detect wall rollback against lastSeenWall
and purge expired/unsafe content before listening. Healthy cleanup target is <=5s; if
storage fails, lock/show STORAGE_FAILED, never claim deletion, and do not serve stale
records while retrying bounded cleanup. An unavailable process purges before serving
again. Server/VM backups, COW snapshots, swap, hibernation images and dump/support bundles
must exclude application content; see [deployment](contracts/deployment.md).

Deletion means removal from live application state and configured recovery/history
systems. It is not a claim of forensic SSD/RAM secure erasure or control over a malicious
member's external copies. The operator must not enable hidden provider retention.


## Short invitation update — 2026-12-02

InvitationCode is exactly six characters from A–Z/0–9. invitationHash is
SHA256 of compact JSON `[2,"invitation",code]`; roomId is canonical base64url of its first16
bytes. It is a non-secret locator with the code's bounded entropy, not a random member
capability. Reject reservation collisions with any retained room/prepare/end locator.
The original metadata protection deadlines remain ten minutes. New waiting rooms expire
at createdAt+300000; the waiting deadline also caps pre-update ten-minute records to five
minutes without rewriting established room content. The record reader accepts that old
stored timestamp for compatibility, but never serves an old waiting room past the cap.
Old long pending invitation material is invalid locally and cleared before new admission;
established member records with no invitation secret retain their independent tokens.


## Local canvas visibility — 2026-12-03

Trusted chrome.storage.local has the additional fixed key `canvasEnabled:Boolean`.
Missing data defaults true to preserve existing installations. Invalid/unreadable data
fails hidden and can be replaced only by an explicit validated popup setting operation;
it must not block room recovery or Leave. Writes are serialized. False survives popup
close, tab/navigation/focus changes, extension/worker/browser restart and room deletion.
It contains no canvas, invitation, participant or browsing data, is never uploaded and
is retained as a nonsensitive local preference until reset/uninstall. Position and color
remain in their existing record and are unchanged by visibility updates.
