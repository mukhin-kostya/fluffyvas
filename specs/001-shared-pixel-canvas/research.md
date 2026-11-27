# Research: Direct, Serverless Shared Pixel Canvas

**Date**: 2026-11-28
**Status**: Complete; replaces the prior server-based connection design.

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
and returns a complete answer; the inviter explicitly imports that answer. Both use an
existing private authenticated channel outside FluffyVas. Wait for ICE gathering to finish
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

## 3. Authentication, admission and replay protection

**Decision**: Initially trust the private authenticated channel used for the complete
offer and answer. Pin their SHA-256 DTLS fingerprints, bind the answer to the exact offer
hash, challenge, invitation/session IDs and role, and admit only the one answer the owner
selects. Confirm the bound identities over DTLS before sharing pixels. Offer a full
fingerprint view in the trusted popup for independent comparison when desired.

**Rationale**: DTLS protects the connection to the supplied fingerprint, not the intended
human if an attacker replaces both bundles. An invitation-secret MAC would prove only
possession of that invitation. Do not add a custom identity protocol or claim protection
against a compromised private exchange. Consumed/cancelled/expired status is enforced by
the inviter locally; another installation cannot query a nonexistent global registry.
A copied code never transfers the private certificate key.

**Alternatives considered**: Treating a matching public session ID or open channel as
authentication is unsafe. Automatic first-answer selection could admit the wrong person.

**Source**: [WebRTC authentication and out-of-band verification](https://www.rfc-editor.org/rfc/rfc8827.html#section-9.1).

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

## 7. Constitution and validation

**Decision**: Preserve the already documented user-directed exception only for STUN/ICE
UDP discovery metadata. Protect application data with pinned DTLS; users must deliver
manual codes through an authenticated private channel. Server authorization requirements
are inapplicable because there is no application server; each peer enforces its own
session admission and lifetime. Do not change the constitution text in this planning pass.

**Rationale**: No discovery traffic is mislabeled encrypted and no hidden fallback is
introduced. Initial private exchange is a documented prerequisite, not a capability of
STUN. Release checks cover code tampering/replay, certificate persistence, failed direct
paths, clock rollback, manual resumption, and absence of application HTTP/WebSocket traffic.
Use Node tests, browser-native RTC tests and Playwright persistent profiles, then two
physical computers on different networks. Local fixture servers are test tooling only.

**Alternatives considered**: Pretending every network pair is reachable, or that STUN
supplies signaling/revocation, would contradict both WebRTC behavior and truthful UX.

**Sources**: [STUN](https://www.rfc-editor.org/rfc/rfc8489.html),
[ICE](https://www.rfc-editor.org/rfc/rfc8445.html),
[Playwright extension testing](https://playwright.dev/docs/chrome-extensions).
