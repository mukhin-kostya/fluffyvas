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
| Canvas | 64 × 64 cells, row-major; exactly 4,096 palette indices |
| Palette indices 0–7 | White, black, red, orange, yellow, green, blue, purple |
| Palette colors | `#FFFFFF`, `#000000`, `#E53935`, `#FB8C00`, `#FDD835`, `#43A047`, `#1E88E5`, `#8E24AA` |
| Manual code | At most 96 KiB encoded text, 64 KiB decoded bundle, SDP at most 48 KiB |
| Candidates | At most 64 in one complete description; never accept remote ICE-server configuration |
| Peer data frame | At most 16 KiB UTF-8 |
| Invitation / interruption retention | At most 600 seconds locally |
| Live peer proof / active-view lease | At most 5 seconds from challenge/lease issuance |

## Installation and Preferences

`installationId` is local random identity, not a verified human account. Keep local
viewport placement and selected color until reset/removal. Only one pending or active
session is permitted per installation; tabs are views, never additional participants.
No installation, page, URL, title or browsing-history registry is uploaded anywhere.

## Invitation and Manual Exchange (local)

Fields: `invitationId`, `sessionId`, `ownerInstallationId`, `ownerParticipantId`,
`createdAt`, `expiresAt`, live monotonic deadline, `offerChallenge`, exact exported
offer digest, pending peer connection identity, and state pending/selected/cancelled/expired.

The owner creates the offer. The guest creates its own participant ID and certificate
and returns an answer that binds its own fingerprint to the owner's offer hash, session,
invitation, role and challenge. Owner selects one exact answer; persist selection and
peer fingerprint before enabling drawing, reject all later different answers. Reimporting
the exact in-progress bundle is idempotent and does not replace a connection.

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

`committed` contains revision, grid, hash, and owner/guest operation watermarks.
`prepared?` contains at most one candidate revision, base revision/hash, batch, grid,
operation digest and new watermarks. Atomically store committed snapshot/decision and
watermarks before sending persistence acknowledgments. Retain at most the latest
committed snapshot and one prepared snapshot, not drawing history.

Actor counter below the committed watermark returns STALE_OPERATION without mutation;
at the watermark compare the retained latest operation digest. Exact repeats return
latest status; altered repeats fail. New counters must exceed the watermark; gaps from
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

Existing ICE paths can recover automatically within 30 seconds. New candidates or a
replacement peer connection require manual resume bundles, with the same pinned
certificates, an increasing owner generation and fresh challenges. Time spent waiting
for a person to copy/paste is separate from bounded gathering/active connection work;
all waiting is capped by the remaining invitation/recovery lifetime and native ICE viability.

## Overlay View and Storage Access

Retain the existing worker-issued single-use mount capability and active-view lease,
bound to registered top-frame document and actual child tab/frame/document. Only one
focused supported view receives pixels or submits input. The page shell sees placement
and bootstrap only; the popup alone handles full pairing/resume codes.

Restrict preference JSON storage to `TRUSTED_CONTEXTS`; extension-origin IndexedDB is never exposed
through host-page messages or an arbitrary storage API. Content scripts cannot request
certificate or canvas reads. Preferences remain separate from expiring session material.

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
