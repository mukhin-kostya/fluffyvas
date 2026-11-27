# Manual Pairing and Resume Contract v1

## Scope and Encoding

FluffyVas has no signaling endpoint, WebSocket connection, TURN configuration, polling,
hosted mailbox or relay. STUN only discovers candidates. Users manually exchange the
complete offer and reply using any method they choose. No account, authenticated private
channel or independent human-identity verification is required. The
extension never sends those messages on their behalf or opens arbitrary URLs from them.

A code is `FV1:` followed by base64url of one UTF-8 JSON object. Maximum encoded input
is 96 KiB, decoded object 64 KiB, SDP 48 KiB and 64 candidates per description. No archives,
compression, attachments, remote references or executable content are accepted. Validate
size before decoding/allocation, then exact fields/types and SDP bounds before side effects.
Codes are long connection messages, not a short room number; show Copy and paste controls
only in the trusted popup, never in page DOM, URLs, logs or telemetry.

## Bundle Fields

| Field | Meaning / validation |
| --- | --- |
| `v`, `kind` | Version 1; `offer`, `answer`, `resume-offer` or `resume-answer` |
| `sessionId`, `invitationId` | Random owner identifiers, matched to local pending/established context |
| `generation` | 0 for initial pairing; increasing owner-issued value for resume |
| `participantId`, `installationId`, `role` | Sender identity; owner offers, guest answers; distinct installations |
| `createdAt`, `expiresAt` | UTC maximum lifetime, no more than 600 seconds; resume clamped to existing local recovery expiry |
| `challenge` | Fresh random offer challenge, echoed by its answer |
| `sdp`, `fingerprint` | Complete local description and matching SHA-256 DTLS fingerprint |
| `offerHash` | Answers only: SHA-256 of the exact decoded offer bytes |
| `ownerFingerprint` | Answers only: echo of the owner fingerprint from that offer |

Require exactly one application data transport, no audio/video media sections, no remote
ICE-server directives and no relay candidates. Pin the described fingerprint; native DTLS
must prove its private key before any canvas or application snapshot is sent. The answer
must match the exact offer bytes/hash and current pending context, not only a session ID.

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

Pairing selects connection details; it does not verify a real-world person. If those
details are substituted, the selected peer may be someone else. Explain that codes expose
address/ICE metadata and let users choose their exchange method without a channel check
or extra identity ceremony. Native DTLS/fingerprint validation remains enabled. It proves
the selected key's possession, never trustworthiness of the participant or their messages.
The same [peer capability limits](peer-protocol.md#connected-peer-capability-boundary)
apply to every successfully connected participant.

## Manual Resume and Retry

- An unchanged existing ICE path may recover on its own within 30 seconds while input
  is locked. Retry cannot silently create new descriptions and exchange them through STUN.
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

One pending offer/answer exchange per installation; one selected guest; at most three
code generations per minute and five invalid imports per minute, with a visible bounded
cooldown. Keep at most 128 non-secret replay markers until known code expiry, never more
than 600 seconds from marker creation; if full, defer new pairing instead of evicting
unexpired protection. These are local resource protections, not global per-IP admission quotas.
Never disconnect a healthy pair for unrelated invalid input.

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
