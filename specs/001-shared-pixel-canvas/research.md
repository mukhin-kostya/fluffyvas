# Research: Direct, Serverless Shared Pixel Canvas

**Date**: 2026-11-28
**Status**: Complete; aligned with constitution v2.0.0 and connected-peer containment.
**Amendment**: Accepted clarification policies, exact schemas and message numbering are
incorporated in decisions 9–16; these decisions describe the implementation design.

## 1. Zero application infrastructure cost

**Decision**: Ship one browser extension. Use native WebRTC data channels and
`stun:stun.cloudflare.com:3478`; no application backend, signaling service, WebSockets,
TURN, SFU, relay, database service, accounts, API keys, or billable application hosting.
Use TypeScript 6.0.x, Canvas 2D, native DOM controls and CSS; no React or UI framework.
Node.js 26.x LTS is development/test tooling only, not an application runtime dependency.

**Rationale**: This directly implements the revised user instruction. Cloudflare documents
its STUN endpoint as free and unlimited at this research date. That removes application
infrastructure charges, not the user's ordinary internet/device costs or the need for
an existing channel through which people exchange connection messages.

**Alternatives considered**: The earlier WSS/backend design is removed. TURN and managed
free-tier signaling are excluded, even if a provider initially offers free usage.

**Sources**: [Cloudflare endpoint](https://developers.cloudflare.com/realtime/turn/),
[Cloudflare free STUN](https://developers.cloudflare.com/realtime/turn/faq/).

## 2. Manual non-trickle signaling

**Decision**: Generate a complete offer in the inviter's popup; the recipient imports it
and returns a complete answer; the inviter explicitly imports that answer. Both use a
user-chosen exchange method outside FluffyVas; no channel or human-identity verification
is required by the extension. Wait for ICE gathering to finish
and export the updated `localDescription`, not the preliminary `createOffer` result.
Exchange bounded versioned text bundles, never a URL or a short server-resolved room code.

**Rationale**: STUN discovers addresses; it does not find the partner or carry offer/answer
messages. Manual exchange supplies signaling without hosting. Both browsers must remain
open during initial pairing; if the pending peer connection is destroyed, generate fresh
codes rather than pretending its old SDP is still usable.

**Alternatives considered**: Automatic discovery requires another rendezvous mechanism.
WebSockets, hosted mailboxes, public paste services and hidden HTTP polling violate scope.

**Sources**: [Official signaling guide](https://webrtc.org/getting-started/peer-connections),
[W3C ICE gathering](https://www.w3.org/TR/webrtc/#dom-peerconnection-ice-gathering-state).

## 3. Pairing without accounts or human-identity verification

**Decision**: Users choose how to exchange complete offer/reply messages. Do not require
an authenticated private conversation, account, identity provider, independent fingerprint
comparison or authorization service. Retain native SHA-256 DTLS fingerprint checks, the
exact offer hash/challenge/session binding and explicit selection of one reply. Reconnection
pins identify continuity with that selected connection key, not a verified human.

**Rationale**: Constitution v2.0.0 makes every connected participant untrusted regardless
of delivery method. Substituting connection information can change who connects; an
established encrypted channel does not verify a person's identity. Disclose addresses,
ICE metadata and this identity limit, and recommend careful sharing without enforcing an
external-channel policy. A copied code does not export the certificate private key.
Local single-use selection and bounded replay markers still prevent accidental stale
session reuse; there is no global invitation registry or extra authentication ceremony.

**Alternatives considered**: Mandatory private authenticated delivery would reinstate a
rejected prerequisite. Removing browser transport validation would weaken encryption
without helping the intended simple pairing flow.

**Source**: [WebRTC transport and identity](https://www.rfc-editor.org/rfc/rfc8827.html#section-9.1).

## 4. Stable peer identity for manual recovery

**Decision**: Generate one per-session `RTCCertificate`, persist it by structured clone
in extension-origin IndexedDB, and supply it in `RTCConfiguration.certificates` for every
replacement connection in that session. Keep the peer's original pinned fingerprint.
A manual resume offer/answer may change ICE credentials and candidates, but not the
session identity, participant roles or certificate fingerprints. Do not serialize the
certificate through JSON Chrome storage or export its key in a pairing code.

**Rationale**: The WebRTC specification explicitly supports certificate serialization
and persistent storage. Browser tests must prove certificate round-trip and fingerprint
reuse in supported Chrome. If the certificate or matching recovery record is missing,
expired, unreadable or inconsistent, remain locked and require fresh pairing; never
silently accept a changed fingerprint. No application-designed HMAC/key-rotation protocol
is necessary. Certificate existence alone does not authorize an expired session.

**Alternatives considered**: A fresh unpinned certificate weakens recovery authentication.
A shared recovery secret plus fingerprint rotation adds protocol surface without need.

**Sources**: [RTCCertificate persistence](https://www.w3.org/TR/webrtc/#rtccertificate-interface),
[certificate configuration](https://www.w3.org/TR/webrtc/#dom-rtcconfiguration-certificates).

## 5. Recovery, deadlines and leaving

**Decision**: A quiescent established channel may recover automatically for up to 30 seconds
only while its completed handshake, confirmed state and message windows remain intact.
Require a response to a new challenge from that attempt; do not repeat its handshake.
Unresolved transactions, lost continuity, a valid lock-boundary transaction, closure or
timeout require manual replacement even if the old network path remains reachable.
A new generation/ICE negotiation requires another complete manual offer/answer exchange,
with an increasing owner generation and fresh challenges. Keep drawing locked until
pinned identity, live peer proof and provable state continuity/reconciliation are restored. Retain
recovery material for at most ten minutes after last mutually confirmed contact.

Human handoff is a separate waiting state. Gathering and active negotiation have bounded
work; native ICE failure can invalidate a code before its ten-minute maximum lifetime.
Never keep displaying a failed code as usable. The pairing contract defines exact timers.

Leave deletes local session content and certificates immediately and sends a best-effort
DTLS Leave message. An unreachable peer locks when proof expires, no later than five
seconds from its challenge issuance, and
purges on its local recovery deadline or next activation; no remote deletion acknowledgment
is invented. Normal operating-system clocks are assumed for expiry across restart; live
checks are monotonic, and detected clock rollback fails closed. No claim of resistance to
an attacker controlling the operating system's clock or storage is made.

**Alternatives considered**: `restartIce()` cannot convey new descriptions by itself.
There is no central lease, revocation list, trusted time service, quota or presence server.

**Source**: [W3C ICE restart](https://www.w3.org/TR/webrtc/#dom-rtcpeerconnection-restartice).

## 6. Unchanged extension architecture and pixel consistency

**Decision**: Retain the Manifest V3 service worker for privileged routing, the singleton
`WEB_RTC` offscreen owner, the authorized extension-origin canvas iframe, optional site
grants, top-layer edge dragging, local placement, and one active-view lease. Keep the
fixed inviter sequencer and bounded prepare/commit/ack protocol, including preservation
of a durable commit after final-ack loss. Remove all service leases and server dependencies.

Use one origin-private IndexedDB database for transactional certificate, membership,
snapshot and retention updates. This renews identity lifetime with the active session and
avoids cross-store partial commits. The worker brokers Chrome preference storage and
coordinates deletion; offscreen owns native session persistence. Retain only bounded
non-secret replay IDs after Leave/cancellation, at most 600 seconds, with no content/key.
No certificate object is passed through runtime JSON.

**Rationale**: These choices address tab continuity, page isolation and confirmed-work
recovery independently of how initial signaling is delivered. Canvas and application
packets remain DTLS-encrypted; Cloudflare sees discovery metadata, not pixels. Both peers
learn connection addresses and users' chosen external channel sees the exported bundles.

**Sources**: [Offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen),
[storage](https://developer.chrome.com/docs/extensions/reference/api/storage),
[messaging security](https://developer.chrome.com/docs/extensions/develop/concepts/messaging#security-considerations),
[WebRTC data channels](https://www.rfc-editor.org/rfc/rfc8831.html).

## 7. Constitution v2.0.0 and validation

**Decision**: Apply constitution v2.0.0 directly. Native encrypted WebRTC carries application
data; its STUN/ICE UDP allowance covers discovery metadata. No plan-only exception,
server-authorization exemption or mandatory private-channel prerequisite is needed.
No constitution changes are made in this planning pass.

**Rationale**: The governing rule is that even a malicious connected participant can affect
only valid pixels and the bounded session protocol. Sharing method and human identity
cannot expand those capabilities. No account service, hosted backend or hidden fallback
is introduced. Local popup/frame sender validation remains necessary for extension-internal
capabilities; that is separate from account or human-identity verification.

**Alternatives considered**: Retaining a blanket PASS with an informal exception would
misrepresent the now-amended constitution. Treating a paired peer as trusted would fail
its core containment requirement.

**Sources**: [Project constitution](../../.specify/memory/constitution.md),
[Chrome messaging security](https://developer.chrome.com/docs/extensions/develop/concepts/messaging#security-considerations).

## 8. Containment pipeline and limits of peer claims

**Decision**: RTC bytes pass through bounded decoding, exact schema/role/phase validation
and a pure protocol reducer. It emits only typed canvas deltas and fixed session effects.
The renderer and persistence adapter accept those effects, never raw peer objects or
peer-selected internal runtime commands. Local preference, browser, page and permission
operations have no network dispatch path. Add connected-attacker tests for that boundary.

**Rationale**: An offscreen runtime sender is privileged locally but processes hostile bytes;
sender validation alone cannot make its forwarded payload trustworthy. A malicious peer
may lie about persistence, withhold messages, change allowed pixels or leave. Hashes and
ACKs cannot prove honest remote storage or prevent those allowed behaviors. Convergence
and remote durability guarantees apply to conforming implementations; containment applies
to every input. Recompute snapshots/hashes from validated transaction history locally and
reject impossible phase transitions. A guest's claimed higher commit cannot promote the
owner's merely prepared transaction; the fixed owner is the only commit authority.

**Alternatives considered**: A generic peer-to-runtime bridge would expose privileges.
Byzantine consensus or a new identity service would add scope without preventing a partner
from painting valid pixels; neither is required for canvas/page isolation.

**Sources**: [Chrome messaging security](https://developer.chrome.com/docs/extensions/develop/concepts/messaging#security-considerations),
[Chrome secure extension guidance](https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure),
[Data-channel transport security](https://www.rfc-editor.org/rfc/rfc8831.html#section-7).

## 9. Exact finite schemas and bounded decoding

**Decision**: Specify every peer payload in [peer-schemas.md](contracts/peer-schemas.md),
every runtime/bootstrap/output payload in [runtime-schemas.md](contracts/runtime-schemas.md),
and all four manual bundle kinds in [manual-pairing.md](contracts/manual-pairing.md).
Reject unknown types, extra fields, duplicate decoded JSON keys, implicit coercions and
invalid values. All shapes have explicit size/collection/property/depth bounds. Peer/manual
text gets a bounded lexical preflight before application parsing; already decoded Chrome
runtime values get bounded shape validation before copying or effects. Use explicit small
TypeScript validators; no new production validation dependency is selected.

**Rationale**: TypeScript's compile-time types cannot validate hostile wire values.
An exact per-type table makes each peer capability and each local sender's privilege
reviewable. Byte limits bound input; structural limits also bound traversal, hashing and
allocations. Chrome serializes runtime messages as JSON, so their contract uses only
explicit JSON values, never certificates or arbitrary object prototypes.

**Alternatives considered**: Open-ended dictionaries, permissive extra-field stripping,
and forwarding raw peer objects would make the capability boundary ambiguous. A shared
generic remote-command dispatcher is prohibited. A JSON validation package is not needed
for this fixed small protocol; it can be reconsidered only with a concrete justification.

**Sources**: [JSON limits and interoperability](https://www.rfc-editor.org/rfc/rfc8259.html#section-9),
[Chrome message serialization/security](https://developer.chrome.com/docs/extensions/develop/concepts/messaging).
The particular application limits are design decisions, not values required by those sources.

Manual bundles tolerate creation times at most 30 seconds ahead of the local clock to
avoid rejecting ordinarily maintained devices for small clock skew. Declared lifetime is
still at most 600 seconds; on first import clamp the monotonic remaining lifetime to the
minimum of remote expiry minus local time, 600 seconds and any existing recovery remainder.
Reject a nonpositive remainder. This bounded tolerance is an application choice, not a
claim of shared authoritative time; duplicate imports never recalculate or renew a deadline.

## 10. Message numbers and operation identity

**Decision**: Number every peer frame per sending direction and authenticated generation,
every runtime frame per bound local channel, and manual bundles as offer 1 / answer 2 in
their exact exchange. Validate schema/context before repeat classification, and apply
new-message phase transitions only after excluding valid duplicates. Keep bounded recent
digest windows plus high-water numbers; repeated messages cannot repeat effects, renew
presence or extend retention. Native reliable ordered RTC handles transport retransmission;
there is no application resend timer or ACK-of-ACK protocol. Keep the existing durable
actor operation counters/digests/watermarks across replacement connections.

**Rationale**: A frame number answers whether delivery already occurred in this channel;
an operation counter answers whether the drawing operation is already durably committed.
They cannot replace each other across reconnects. Resetting frame numbers requires a new
authenticated generation/channel; loss of routing state requires reconciliation, not
blindly executing the old intent under a new number. Bounded history is sufficient when
older valid repeats never produce effects.

**Alternatives considered**: A global permanent message-ID log conflicts with bounded
retention. Per-frame application retries duplicate reliable transport and can amplify
ACK traffic. Relying only on a new frame number would repeat an old drawing after recovery.

**Source**: [WebRTC channel reliability and ordering](https://www.rfc-editor.org/rfc/rfc8831.html#section-6.4).
Numbering, deduplication and durable operation fences are application design decisions.

## 11. Accepted failure, admission and readiness policies

**Decision**: Incoming protocol/processing-limit violations close the connection and lock
drawing immediately, preserving confirmed work only until the preexisting recovery
deadline. Require explicit Retry and original identity/state/readiness checks. Valid
duplicates are harmless; outgoing backpressure merely pauses local admission. The
installation has independent rolling 60-second windows for three generation starts and
five invalid imports; popup closure does not reset either. Proof for a challenge issued
at t expires by t+5 seconds, irrespective of when its answer arrives.

**Rationale**: These apply the three accepted clarification answers and normalize the
spec's timing to its previously chosen protocol. Keeping protocol errors distinct from
outgoing congestion avoids disconnecting conforming peers when the local sender pauses.
Non-secret admission timestamps live in a fixed native IndexedDB record owned by the
coordinator, independently of expiring drawings and popup/worker state. They age out after
60 seconds; restart preserves only each window's unexpired remainder using the same local
clock assumptions as expiry. A detected clock discontinuity fails closed with one bounded
60-second admission wait. This adds no offscreen Chrome API dependency or database broker
message. The limiter is not a global or independent-installation abuse quota.

**Alternatives considered**: Ignore/throttle malformed peers while continuing to draw was
not selected. Fixed cooldowns or popup-reset counters would contradict the rolling-window
answer. Receiving a delayed proof cannot move that proof's original deadline.

**Source**: [Accepted clarifications and requirements](spec.md#clarifications), FR-019/022/027/031.

## 12. Site access without broader metadata permissions

**Decision**: Require Chrome 133+ and use a trusted-popup action routed to
`chrome.permissions.addHostAccessRequest({tabId})` for the current focused tab. Chrome
resolves the site's top origin and grants persistent site access only when accepted.
Use tab identifiers without reading tab URLs/titles; no `tabs`, `activeTab` or history
permission is added. On removal/denial, remove/revoke that view while preserving RTC and
confirmed drawing. No automatic re-request; a grant requires fresh view state/readiness.

**Rationale**: The earlier current-site request wording did not explain how to select an
ungranted origin without URL access. This native API resolves it with a bounded local
intent and browser-owned confirmation. Its promise resolving is not proof of a grant;
the worker rechecks actual site access. Requests reset on cross-origin navigation.

**Alternatives considered**: Adding `tabs`/`activeTab` just to read the ungranted URL is
unnecessary. Arbitrary caller-supplied host patterns and automatic repeated prompts would
broaden local authority and contradict the accepted denial/revocation policy.

**Source**: [Chrome permissions API](https://developer.chrome.com/docs/extensions/reference/api/permissions#method-addHostAccessRequest).

## 13. Preference permissions and document authority

**Decision**: Use only `preferences.commit` for preference writes, with an exact sender/
field table: registered shell position only; bound local popup/overlay controls position
and color; offscreen/peer no preference writes. The constitution constrains all artifacts,
the spec defines product behavior, and plan/contracts refine implementation. Contradictions
block affected task extraction until reconciled and the design gate is rerun.

**Rationale**: This implements the user's explicit direction and removes the overlapping
preferences.set route. Provenance and sender checks are local responsibilities; network
data cannot become a privileged command by passing through an offscreen context.

**Alternatives considered**: Two aliases with different key scopes and silent precedence
among conflicting contracts leave authorization and acceptance behavior ambiguous.

**Sources**: [Constitution governance](../../.specify/memory/constitution.md#governance),
[Plan alignment gate](plan.md#document-authority-and-alignment-gate).

## 14. Post-task analysis: recovery paths and executable MVP

**Decision**: Keep all fourteen peer types and the once-per-generation handshake. Limit
same-channel automatic recovery to quiescent retained state: no unresolved sent proposal,
preparation or unacknowledged commit at lock entry. Preserve the generation and message
numbers and require a challenge issued during the current attempt. Full summary/snapshot/
applied/ready reconciliation runs only on a replacement generation after manual exchange.
A valid proposal/prepare racing with a quiescent lock applies no pixels and falls back to
ordinary manual recovery; malformed/unauthorized input retains the protocol-error policy.
The same existing retention and automatic-work deadlines apply to both paths.

Move the first-site grant/removal implementation into T027/US1 and the existing single
preference-write handler into T038/US2. Later T057/US3 and T065/US4 extend/use those modules;
they do not introduce prerequisites for first-site consent or palette selection.

**Rationale**: Analysis A1 found that a second full sync on the surviving channel had no
legal phase under the one-shot schemas. The conservative continuity gate removes that
contradiction without adding wire types, round IDs, another challenge protocol or an
in-band synchronization initiator. Interrupted/uncertain transactions still preserve
durable commits and use the already designed manual reconciliation. Analysis I1 found
that the recommended MVP relied on later P2 permission/preference handlers; its happy-path
test now starts from a clean install and uses real palette persistence.

**Alternatives considered**: Repeating hello at message one on the old generation breaks
numbering and replay fences. A new in-band synchronization-round protocol adds barriers
and correlation fields unnecessary for this fix. Calling a pregranted test fixture a
clean-install MVP hides a dependency instead of completing its user flow.

**Sources**: [Surviving-channel contract](contracts/peer-protocol.md#surviving-channel-quiescent-continuity-only),
[replacement reconciliation](contracts/peer-protocol.md#replacement-generation-full-state-reconciliation),
[MVP ownership](plan.md#executable-mvp-boundaries), [task dependencies](tasks.md#exact-task-prerequisites).

## 15. Implementation: expire local status across IPC delay

**Decision**: Add the bounded local-output SessionStatus.proofExpiresInMs field. Each
worker/view derives a conservative deadline from its own correlated view.read issuance,
subtracts elapsed time when forwarding, and ignores events for renewal/unlock. Preserve
the independent view lease for locked controls. Peer wire schemas and their fourteen
message types remain unchanged.

**Rationale**: A boolean Connected value alone cannot communicate how much of the existing
challenge-issuance deadline remains when a status reply is delayed between contexts.
The remaining duration is derived locally from validated proof, not supplied by a peer.
Using request issuance prevents receipt latency from extending that duration.

**Alternatives considered**: Starting a new five-second timer at receipt would weaken
FR-019/SC-007. Using the view lease for peer presence would also disable movement/Leave
controls that must remain available without a connected peer. No new server is needed.

**Sources**: [Readiness requirements](spec.md#connection-states-and-recovery),
[local output contract](contracts/runtime-schemas.md#canvas-and-status-output-schemas).

## 16. Implementation: local replay hashing on ordinary HTTP pages

**Decision**: Bundle the SHA-256 submodule of pinned `@noble/hashes` 2.4.0 for local
runtime replay comparison when SubtleCrypto is unavailable. Keep browser-native Web
Crypto for manual/peer digests, and native RTCCertificate/DTLS for transport identity
and encryption. Ship the dependency's MIT notice in the local extension package.

**Evidence**: Native Chromium tests on a routed public HTTP fixture reported both
isSecureContext=false and SubtleCrypto absent in the isolated content-script world;
the same shell worked on trustworthy loopback. The compatibility digest matches native
SHA-256 across padding/maximum-size boundaries, and ordinary HTTP mounting now passes.

**Alternatives considered**: Restricting the product to HTTPS would remove planned HTTP
support. Moving hashing through another message bridge complicates the very channel
whose replay checks must run first. Writing a new hash implementation adds unnecessary
review risk. Only the packaged SHA-256 submodule is imported, with no remote executable
dependency or additional network endpoint.

**Source**: [Library implementation and usage](https://github.com/paulmillr/noble-hashes).

## 17. Implementation: bounded outgoing control frames

**Decision**: Pause admission of new drawing at the existing high-water mark. Preserve
already numbered transaction/control frames in an ordered native-adapter queue bounded
at 32 frames / 512 KiB; drain below the existing low-water mark. Do not enqueue periodic
heartbeats while high-water pressure remains. Clear this volatile queue on closure.

**Rationale**: A local high-water check must not fail an already-started durable transaction
merely because its acknowledgment is ready while the native send buffer is full. This
queue preserves order without introducing retransmission timers or an offline drawing
queue. Existing progress/proof deadlines still apply. A deterministic adapter test checks
both watermarks, order, capacity and closure cleanup.


## 18. Implementation: role-specific manual recovery controls

**Decision**: Include recoveryRole (owner, guest or null) in the exact local SessionStatus
schema. Derive it only from the validated retained session. The popup offers generation
creation to the original owner and recovery-offer acceptance to the original guest.
The owner imports the resume-answer through existing pair.acceptReply, as contracted.

**Rationale**: The previous local status shape could not select the two different recovery
controls without exposing membership records or deliberately offering an unauthorized
button. This is local output metadata only; the fourteen peer schemas and permissions
are unchanged. The constitution/specification recovery behavior is preserved.

## 19. Implementation: focused-document identity without browsing permissions

**Decision**: Retire active view authority immediately on native focus/tab/permission
changes. Discover the currently granted top document using the documentId returned by a
fixed isolated-world executeScript function that returns undefined and reads no page
content. Inject the shell into that exact documentId. Fence asynchronous discovery by a
local epoch; do not retain or forward URLs/titles. Existing optional host grants plus
scripting suffice. No tabs, activeTab or webNavigation permission is added.

**Rationale**: A tab ID alone survives navigation and cannot authenticate the parent
document. Native injection results provide the required identity without an extra
frame-tree permission. The five-second child lease remains independent of peer proof.
Status deadline invalidation also fences replies issued before an observed lock, so a
late correlated read cannot restore a retired readiness claim.

**Sources**: [InjectionResult and documentIds](https://developer.chrome.com/docs/extensions/reference/api/scripting),
[tab events and host-granted tab properties](https://developer.chrome.com/docs/extensions/reference/api/tabs).

## 20. Implementation: dedicated local edge space and pointer capture

**Decision**: Reserve a six-pixel shell border outside the fixed canvas frame. During an
edge gesture disable pointer events only on the retained iframe, restoring them on all
end/dispose paths. Keep normalized worker-owned placement, compact viewport clamping and
keyboard controls independent of peer drawing readiness. Bundle the static shadow CSS as
text using esbuild's text import attribute; do not fetch styles at runtime.

**Evidence**: Native hit testing reached the correct side handle, but a subsequent move
entered the cross-origin frame before its pending local capture completed. Isolating that
owned frame during the gesture allowed every edge and outside release to pass without
pixel changes. No unrelated page element or whole-page backdrop is needed.

**Sources**: [Build-time text imports](https://esbuild.github.io/content-types/#text),
[local popup action available on the minimum browser](https://developer.chrome.com/docs/extensions/reference/api/action#method-openPopup).
