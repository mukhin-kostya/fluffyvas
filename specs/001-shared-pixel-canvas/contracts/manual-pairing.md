# Manual Pairing and Resume Contract v1

## Scope and Encoding

FluffyVas has no signaling endpoint, WebSocket connection, TURN configuration, polling,
hosted mailbox or relay. STUN only discovers candidates. Users manually exchange the
complete offer and reply using any method they choose. No account, authenticated private
channel or independent human-identity verification is required. The
extension never sends those messages on their behalf or opens arbitrary URLs from them.

A code is `FV1:` followed by canonical, unpadded base64url of one UTF-8 JSON object.
The full pasted input, including the prefix and any surrounding whitespace, is at most
96 KiB; decoded JSON is at most 64 KiB, SDP at most 48 KiB and candidates at most 64 per
description. One KiB means 1,024 bytes. Check the raw input bound before scanning it;
remove leading/trailing ASCII whitespace once for paste convenience, then reject
non-ASCII code characters, interior whitespace, invalid
base64url, a noncanonical encoding or malformed UTF-8. Check the visible input bound
before decoding and the computed decoded size before allocating a decoded buffer.
No archives, compression, attachments, remote references or executable content are accepted.
Validate exact fields/types and SDP bounds before side effects.
Codes are long connection messages, not a short room number; show Copy and paste controls
only in the trusted popup, never in page DOM, URLs, logs or telemetry.

## Exact Bundle Schemas

Every incoming bundle MUST match exactly one of the four schemas below. All listed fields
are required; there are no optional fields, extension maps or additional properties.
Unknown versions, kinds, fields and duplicate decoded JSON member names are invalid.
These schemas describe manual codes only; peer `messageNo` and runtime request numbers
have independent scopes and MUST NOT share a deduplication counter.

Primitive definitions:

- `Id`: exactly 22 base64url characters encoding 16 random bytes, with no padding and a
  canonical re-encoding check. `sessionId`, `invitationId`, `participantId`,
  `installationId` and `challenge` each have this shape; freshly created IDs/challenges
  use the browser cryptographic random generator.
- `UInt`: an integer from 0 through 9,007,199,254,740,991. Wire number tokens use plain
  decimal integer syntax without a sign, exponent or fractional part. Reject overflow.
- `Time`: a positive `UInt` of UTC milliseconds since Unix epoch. `createdAt < expiresAt`
  and `expiresAt - createdAt <= 600000`. At import, allow `createdAt` no more than 30,000
  milliseconds ahead of local wall time to tolerate small differences between normally
  maintained clocks; greater future skew is invalid. Compute the imported remaining
  lifetime as `min(expiresAt - localNow, 600000)` for initial exchange, also clamped to
  the receiver's existing remaining recovery lifetime for resume. Reject a nonpositive
  result, and retain that result as a local monotonic deadline without recalculating it
  on duplicate imports. Detected local clock rollback fails closed. The small future
  tolerance does not extend the local ten-minute cap or an existing recovery deadline,
  and no remote timestamp renews either. There is no globally authoritative clock.
- `Digest` and `Fingerprint`: exactly 64 lowercase hexadecimal characters. A fingerprint
  is the native SHA-256 DTLS fingerprint normalized by removing separators and converting
  to lowercase; it must equal the fingerprint parsed from the complete SDP. Other
  algorithms, ambiguous/multiple distinct fingerprints or mismatches are invalid.
- `SDP`: a nonempty string of at most 49,152 UTF-8 bytes, at most 256 lines and at most
  1,024 UTF-8 bytes per line. CRLF and LF line endings are accepted; no NUL is accepted.
  Apply native SDP syntax validation plus the transport/candidate restrictions below;
  a string satisfying length bounds alone is not valid SDP.

| Field | Meaning / validation |
| --- | --- |
| `v`, `kind` | Version 1; `offer`, `answer`, `resume-offer` or `resume-answer` |
| `messageNo` | Integer 1 for either offer kind, integer 2 for either answer kind |
| `sessionId`, `invitationId` | `Id`; owner-generated session ID and fresh invitation ID for this exchange |
| `generation` | `UInt`; 0 for initial pairing, positive owner-issued value for resume |
| `participantId`, `installationId`, `role` | Sender `Id`, sender `Id`, and literal `owner` for offers or `guest` for answers |
| `createdAt`, `expiresAt` | `Time`; answer expiry cannot exceed its matched offer's expiry |
| `challenge` | `Id`; fresh random offer challenge, echoed exactly by the answer |
| `sdp`, `fingerprint` | `SDP` and `Fingerprint`; complete description and matching native certificate pin |
| `offerHash` | `Digest`, answers only: SHA-256 of the exact decoded offer bytes, before JSON normalization |
| `ownerFingerprint` | `Fingerprint`, answers only: exact echo of the owner fingerprint from that offer |

The common field set is exactly `v`, `kind`, `messageNo`, `sessionId`, `invitationId`,
`generation`, `participantId`, `installationId`, `role`, `createdAt`, `expiresAt`,
`challenge`, `sdp`, `fingerprint` (14 fields).

| Kind | Exact field set and fixed values | Local context and permitted transition |
| --- | --- | --- |
| `offer` | Common set; `v=1`, `messageNo=1`, `generation=0`, `role="owner"` | Guest has no different active/pending session; sender installation differs from local; user consent may start one guest exchange. |
| `answer` | Common set plus `offerHash`, `ownerFingerprint` (16 fields); `v=1`, `messageNo=2`, `generation=0`, `role="guest"` | Owner has the exact live pending offer; all session/invitation/challenge/hash/pin values match; sender differs from owner; atomically select this one answer. |
| `resume-offer` | Common set; `v=1`, `messageNo=1`, `generation>0`, `role="owner"` | Guest has the unexpired established disconnected session, original sender/installation/pin and role; generation exceeds the last authenticated generation. Acceptance is provisional until DTLS proof. |
| `resume-answer` | Common set plus `offerHash`, `ownerFingerprint`; `v=1`, `messageNo=2`, `generation>0`, `role="guest"` | Owner has the exact live pending resume offer and original guest pin/IDs; generation equals the persisted newly issued offer generation; atomically select one matching answer. |

Before native SDP application, use one bounded lexical/structural scan of the decoded
bytes: root object depth 1 only, no arrays or nested objects, at most 16 members, decoded
member names at most 16 characters, and string/numeric bounds from the selected schema.
Decode escapes when comparing member names so differently escaped duplicate keys are
rejected. Count UTF-8 bytes and structural tokens without recursive descent or a second
unbounded parse tree. Then parse once, enforce the exact field set and validate semantic
bindings. Work is linear in at most 65,536 decoded bytes plus the bounded SDP scan.
No certificate creation, native remote-description application, generation persistence,
selection or session-content storage mutation occurs before these checks and local
admission checks pass. Updating the bounded local admission timestamps after detecting
invalid input is the explicit non-content exception; it does not apply a bundle's effects.

Require exactly one application data transport, no audio/video media sections, no remote
ICE-server directives and no relay candidates. Pin the described fingerprint; native DTLS
must prove its private key before any canvas or application snapshot is sent. The answer
must match the exact offer bytes/hash and current pending context, not only a session ID.

## Numbering and Duplicate Imports

The manual exchange is a two-message transaction: owner message 1, guest message 2.
Its scope is `(sessionId, invitationId, generation)`, with sender role/IDs and exact offer
digest bound by the schemas above. Every new initial or resume exchange gets a fresh
invitation ID and challenge. Numbers do not authorize a sender and are not global counters.
The live data channel starts its own per-generation message sequence independently.

Retain the accepted decoded bundle digest and the locally generated reply only while
that one exchange is pending. An exact in-progress offer/answer reimport returns its
existing local progress or already generated reply; it MUST NOT apply SDP again, create
another peer connection/certificate, select another guest, increment generation, restart
the 30-second work budget or extend any code/recovery deadline. A different decoded
payload with the same already accepted transaction role/number is a conflict and fails
with `STALE_ATTEMPT` or `ANSWER_ALREADY_SELECTED`; it is not a replacement invitation.
Before selection, the owner may explicitly choose one eligible guest answer; after
selection every different answer is rejected. Imports are serialized through one local
coordinator so simultaneous popup submissions cannot both select a peer.

After completion, cancellation or expiry, clear full bundles/reply buffers; bounded
non-secret replay markers and the established session record govern rejection of old
codes. An exact digest alone cannot revive an expired, ended or destroyed attempt.
Invalid manual input never tears down an unrelated established connection. Live-peer
duplicates use the independent [peer contract](peer-protocol.md); a pasted code is not
a data-channel retransmission and cannot mutate its receive sequence.

## Initial Pairing

1. Owner explicitly creates an invitation. Generate fresh session/invitation IDs,
   challenge and per-session certificate; create one peer connection with that certificate,
   only `stun:stun.cloudflare.com:3478`, and the ordered drawing channel.
2. Create/set the local offer. Wait at most 30 seconds for `iceGatheringState` complete;
   export the resulting `localDescription` with its complete candidates. On timeout/native
   failure show an actionable error; never export a partial description as complete.
3. Show “Offer ready — send this connection message.” Keep this exact pending connection
   alive while the owner waits for a reply, subject to the ten-minute maximum and native
   viability. Cancel/replacement destroys its state and invalidates its codes locally.
4. Guest explicitly pastes the offer, reviews sharing/address/retention information and
   accepts. Reject obvious self-pairing, expired/malformed data and any existing different
   active/pending session. Create its own certificate and apply the validated offer.
5. Create/set the guest answer, finish gathering within 30 seconds and export the updated
   local description bound to the offer hash, challenge and owner fingerprint. Show
   “Reply ready — send it back” and then “Waiting for your partner to import the reply.”
6. Owner explicitly pastes the reply from the intended partner. Atomically select that
   answer/fingerprint locally and invalidate admission of any other answer before drawing.
   Apply the answer; start the owner's at-most-30-second connect/authenticate/sync budget.
7. Verify pinned identities over native DTLS plus the application hello, synchronize the
   blank revision-0 canvas, persist paired identity on both and exchange fresh ready proof.
   Only then establish the session and unlock drawing.

The guest's gathering ends with an actionable reply, not a claim of connection. While
waiting for owner import, monitor native failure/closure and TTL; invalidate unusable
codes immediately. Upon authenticated channel establishment, guest authentication/sync
has its own at-most-30-second bound. Do not add a “Reply sent” button or pretend the app
can pause native ICE while a person copies text. Ten minutes is an upper bound, not a
guarantee that a pending description stays viable. A browser shutdown during initial
exchange requires fresh pairing.

Closing the popup alone does not end an exchange. On reopening, retrieve its exact
unexpired offer/reply from the same offscreen owner through popup-only pair.readCode,
and restore its remaining countdown and explicit Copy control. This is a local read,
not generation or a retry. Never reconstruct a completed/failed/cancelled/expired code,
renew its deadline or copy it automatically. Unsubmitted pasted input is not persisted.

Pairing selects connection details; it does not verify a real-world person. If those
details are substituted, the selected peer may be someone else. Explain that codes expose
address/ICE metadata and let users choose their exchange method without a channel check
or extra identity ceremony. Native DTLS/fingerprint validation remains enabled. It proves
the selected key's possession, never trustworthiness of the participant or their messages.
The same [peer capability limits](peer-protocol.md#connected-peer-capability-boundary)
apply to every successfully connected participant.

## Manual Resume and Retry

- A surviving channel may recover quiescent state within 30 seconds under the
  [continuity gate](peer-protocol.md#surviving-channel-quiescent-continuity-only), keeping
  its generation and message numbers and using a new recovery-attempt challenge. It
  never repeats hello/sync/ready on that channel. Unresolved transactions, lost continuity,
  channel closure or timeout instead need manual replacement even on a reachable path.
  Incoming protocol violations always close the
  connection, lock drawing, preserve the confirmed canvas only until the existing
  recovery deadline, and require explicit Retry before manual resume begins. Neither
  the error nor Retry extends that deadline. Retry cannot silently create new descriptions
  and exchange them through STUN.
- If new negotiation is needed, the original owner chooses Create recovery offer, persists
  an increased issued generation, reuses its stored certificate and exports a complete
  `resume-offer`. The guest creates a `resume-answer` using its stored original certificate.
  Both require an unexpired established record and the same session/participant roles.
- Compare advertised fingerprints to the original local pins before applying the remote
  description. DTLS possession proof is still required; public pin equality is not enough.
  No changed certificate or membership is accepted as a resume.
- Only resume a disconnected session. Never replace a healthy current connection due to
  unsolicited pasted or network input. One pending negotiation is allowed; cancel the
  old attempt before manual replacement. Exact in-progress code reimports are idempotent.
  Reject locally consumed/ended invitation/session IDs using bounded non-secret replay
  markers; an old initial offer cannot become a new local pending session after Leave.
- Guest generation acceptance is provisional until DTLS identity is authenticated; forged
  public metadata must not advance its durable anti-replay watermark. Owner-issued
  generations are persisted before export to avoid reuse after a crash.
- Reconcile the committed/prepared state using [peer-protocol.md](peer-protocol.md).
  Finish applied/ready proof before unlocking. Do not overwrite work with a new blank grid.
- Expiry, missing certificate, lost paired record, changed fingerprint or inconsistent
  state requires fresh pairing. A resume code cannot reconstruct an ended session or
  renew its retention merely by being pasted.

## Local Limits and Errors

One pending offer/answer exchange and one selected guest are permitted per installation.
Use two installation-wide rolling 60,000-millisecond windows, shared across all tabs and
popups: at most three admitted code-generation starts and five invalid imports. Count an
admitted generation when it starts, including one that later fails. Count an import only
when validation determines it invalid, including an invalid context/binding; valid input
and exact valid in-progress duplicates do not consume the invalid-import allowance.
When the invalid-import allowance is exhausted, defer further imports before decoding;
do not probe whether the next input might be valid by doing blocked work.

Before admitting work, remove events with age greater than or equal to 60,000 milliseconds.
If the action's own window is full, show the time remaining until its oldest event expires.
Blocked attempts do not append events, extend the wait or reset either window. A blocked
generation leaves importing available if its own allowance and the one-negotiation rule
permit it, and vice versa. Closing/reopening a popup never resets counters. Keep at most
three generation timestamps and five invalid-import timestamps in trusted installation
state; serialize admissions and keep counters independent of disposable popup/view state.
These counters are not session content and Leave does not reset the admission window.
The [data model](../data-model.md) defines their storage/lifecycle.

Keep at most 128 non-secret replay markers until known code expiry, never more than 600
seconds from marker creation; if full, defer new pairing instead of evicting unexpired
protection. These are local resource protections, not global per-IP admission quotas.
Never disconnect a healthy pair for unrelated invalid input or a local admission wait.

Safe errors include INVALID_CODE, WRONG_OFFER, EXPIRED_CODE, STALE_ATTEMPT, SELF_PAIRING,
ALREADY_PAIRED, ANSWER_ALREADY_SELECTED, IDENTITY_MISMATCH, IDENTITY_UNAVAILABLE,
GATHERING_FAILED, DIRECT_CONNECTION_FAILED and RECOVERY_EXPIRED. Do not echo submitted
codes, addresses, SDP or arbitrary rejected fields. Remote consumption/cancellation may
be unknown until handshake failure; do not invent a global-status lookup.

## Privacy and End of Session

Codes contain ICE credentials and address metadata. Copy requires a user click; paste
is explicit input, not automatic clipboard reading. No clipboard permission or background
clipboard polling is required. Never copy automatically after asynchronous gathering;
provide a separate Copy button and selectable text fallback.

Keep pending codes/descriptions only for the current exchange; clear on cancellation,
connection completion, failure or expiry. Session certificates and confirmed snapshots
have the local retention in [data-model.md](../data-model.md). Leave is best-effort peer
notification plus immediate local purge, not server revocation. External copies remain
under the participants' chosen conversation/clipboard retention policies; explain this.
