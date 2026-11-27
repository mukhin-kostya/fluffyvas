# Research: Direct, Serverless Shared Pixel Canvas

**Date**: 2026-11-28
**Status**: Complete; aligned with constitution v2.0.0 and connected-peer containment.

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

**Decision**: Existing candidate paths may recover automatically for up to 30 seconds.
A new connection/ICE negotiation requires another complete manual offer/answer exchange,
with an increasing owner generation and fresh challenges. Keep drawing locked until
pinned identity, live peer proof, and matching committed state are restored. Retain
recovery material for at most ten minutes after last mutually confirmed contact.

Human handoff is a separate waiting state. Gathering and active negotiation have bounded
work; native ICE failure can invalidate a code before its ten-minute maximum lifetime.
Never keep displaying a failed code as usable. The pairing contract defines exact timers.

Leave deletes local session content and certificates immediately and sends a best-effort
DTLS Leave message. An unreachable peer locks within five seconds of proof expiry and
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
