# Research: Shared Pixel Canvas

**Date**: 2026-11-28
**Status**: Complete; decisions below resolve the technical context.

## 1. WebRTC, Cloudflare STUN, and connectivity limits

**Decision**: Use browser-native `RTCPeerConnection` and one ordered, reliable
`RTCDataChannel`, configured with `stun:stun.cloudflare.com:3478`. Do not configure
TURN, an SFU, or a drawing relay in v1.

**Rationale**: These are the user's selected technologies. Cloudflare documents UDP
port 3478 and calls its STUN service free and unlimited as of this research date.
STUN discovers reachable addresses; it does not exchange invitations or relay drawing.
Some NAT/firewall combinations cannot establish a direct connection. Fail visibly
within 30 seconds instead of claiming universal connectivity or adding a paid fallback.

**Alternatives considered**: TURN improves reachability but is outside the requested
STUN-only design. Manual offer/answer copying removes a server but undermines private
single-use invitations and automatic recovery. Neither is selected.

**Sources**: [Cloudflare addresses](https://developers.cloudflare.com/realtime/turn/),
[Cloudflare FAQ](https://developers.cloudflare.com/realtime/turn/faq/),
[ICE](https://www.rfc-editor.org/rfc/rfc8445.html),
[STUN](https://www.rfc-editor.org/rfc/rfc8489.html).

## 2. Explicit user-directed exception to the transport rule

**Decision**: Treat the user's explicit selection of free Cloudflare STUN as a narrow
superseding directive for STUN/ICE address-discovery and connectivity-check metadata.
Record the exception in the plan's constitution check and complexity table; do not
silently describe UDP discovery as encrypted or weaken application-data protection.
The constitution source is unchanged by this planning command.

**Rationale**: The existing rule says “External connections MUST use encrypted transport
with certificate validation.” Ordinary STUN/UDP does not satisfy that sentence literally.
The later user instruction takes precedence for this specific use. HTTPS/WSS signaling
and DTLS-protected canvas traffic remain mandatory. No credentials, pixels, or support
content are placed in STUN requests. Disclose address metadata to the user before pairing.

**Alternatives considered**: Pretending all traffic is encrypted is incorrect. Silently
substituting a different discovery provider or transport would ignore the user's choice.

## 3. Signaling and authorization service

**Decision**: Build a small single-process Node.js 26.x LTS service using `node:https`,
`ws`, and `node:sqlite`. Serve an authenticated WSS protocol for invitations, two-slot
admission, SDP and ICE exchange, revocation, and short authorization leases. Persist only
TTL-limited membership, capability digests, expiry, and idempotency metadata in SQLite;
keep SDP/candidate queues in memory. Never send pixels or canvas snapshots to this service.

**Rationale**: WebRTC requires a separate signaling mechanism. A single process with
transactional admission prevents a third participant and preserves membership across
service restarts. A renewable service lease is necessary even after RTC connects:
otherwise revoked sessions could keep drawing while signaling is unavailable.

**Alternatives considered**: A hosted vendor adds deployment coupling; manual signaling
cannot enforce the invitation lifecycle; a server-side canvas would contradict the
chosen peer data path. A distributed backend is unnecessary for the initial scope.

**Sources**: [WebRTC signaling](https://webrtc.org/getting-started/peer-connections),
[Node release schedule](https://github.com/nodejs/Release),
[Node SQLite](https://nodejs.org/api/sqlite.html),
[ws](https://github.com/websockets/ws/blob/master/README.md).

## 4. Trust and peer authentication

**Decision**: Trust the configured signaling operator for admission and authentic
SDP/DTLS fingerprint distribution. Bind participant slots, fingerprints, session ID,
and connection generation; confirm them in the data-channel handshake. Use random
256-bit capabilities, TLS, and constant-time digest verification. Keep invitation entry
and credential display exclusively in the extension popup.

**Rationale**: DTLS protects data-channel transport, but does not independently prove
that signaling selected the intended person. The invitation is a bearer credential:
whoever receives it first can claim the guest slot. Users must share it privately.
The service sees address/negotiation metadata; the direct peer learns connection addresses.
Do not claim protection against a compromised signaling operator or an authorized partner
copying a drawing. No audio/video capture or media permission is needed.

**Alternatives considered**: Independent fingerprint verification could remove operator
trust but adds a separate user ceremony. Custom encryption is unnecessary for this scope.

**Sources**: [WebRTC security](https://www.rfc-editor.org/rfc/rfc8827.html#section-9.1),
[data-channel transport](https://www.rfc-editor.org/rfc/rfc8831.html).

## 5. Extension lifetime and storage ownership

**Decision**: Use Manifest V3. The service worker owns privileged routing, permissions,
storage, and active-view leases; one offscreen document with reason `WEB_RTC` owns the
peer connection and signaling socket. Offscreen persistence goes through runtime messages.
Set local storage access to `TRUSTED_CONTEXTS` before storing session data. Store only
TTL-limited recovery records in local storage; use session storage for disposable leases.

**Rationale**: Service-worker inactivity can terminate a worker; it must not own RTC.
Offscreen documents support DOM/WebRTC but only the runtime extension API. Session
storage alone does not survive a browser restart, so it cannot implement restart recovery.
Browser termination still requires a locked restart and fresh authorization/synchronization.

**Alternatives considered**: Content-tab ownership breaks tab continuity; keeping the
service worker artificially alive is fragile; permanent local drawing history violates scope.

**Sources**: [Offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen),
[worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle),
[storage](https://developer.chrome.com/docs/extensions/reference/api/storage).

## 6. Canvas rendering, page isolation, and movement

**Decision**: Render with a 2D HTML canvas in a bundled extension-origin iframe. Use a
64-by-64 backing grid and a 256-by-256 CSS drawing area with nearest-neighbor scaling.
A small isolated content script mounts a non-modal manual-popover shell in the top layer,
positions it relative to the viewport, and owns only edge dragging and placement.
Palette, pixels, and session controls stay in the extension-origin frame.

A per-mount random one-time capability travels from the isolated shell directly to its
exact child Window using an exact extension target origin. The child redeems it over
runtime; the worker verifies the capability's registered frame-0 document binding and
the actual child sender tab/frame/document before granting a single active-view lease.
MessageSender does not supply parent ancestry; the targeted capability delivery proves
that binding without an additional frame-tree permission. No canvas content is
released merely because a frame has an extension URL. This handshake is a design inference
that requires hostile-page integration tests.

**Rationale**: Shared page DOM and Shadow DOM alone do not keep pixels private. A page
may embed another exposed extension frame, so origin alone is not sufficient admission.
A page can still hide, remove, or imitate the outer overlay; the trusted popup provides
an independent status and Leave control. Top-layer placement avoids transformed-ancestor
fixed-position behavior; browser tests must verify this working-draft-dependent detail.

**Alternatives considered**: A page-owned canvas exposes data through shared DOM;
Shadow DOM provides styling isolation, not an origin boundary; a browser popup alone
does not meet the embedded movable-canvas requirement.

**Sources**: [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts),
[messaging security](https://developer.chrome.com/docs/extensions/develop/concepts/messaging#security-considerations),
[web messaging](https://html.spec.whatwg.org/multipage/web-messaging.html#security),
[top layer](https://www.w3.org/TR/css-position-4/#top-layer-styling),
[transformed ancestors](https://www.w3.org/TR/css-transforms-1/#transform-rendering).

## 7. Permission model and tab following

**Decision**: Request `offscreen`, `storage`, and `scripting`; request HTTP/HTTPS site
access as optional host permissions after explaining automatic tab following. Register
only top-frame content scripts for granted sites. Read activation/focus IDs rather than
collecting tab URLs or titles. Do not request `tabs`, `history`, camera, microphone,
`debugger`, or `externally_connectable` access. Restrict network host permission to the
configured signaling origin. Expose only overlay entry/assets as web-accessible resources.

**Rationale**: `activeTab` alone cannot follow arbitrary new origins. A user can decline
broad site access and use the overlay only on explicitly granted sites. Unsupported pages
use trusted popup controls. V1 uses the canonical runtime resource origin without dynamic
aliases so mount/sender validation has one origin. Dynamic URLs may reduce fingerprinting
later but do not replace authorization. Browser tests verify the canonical origin boundary.

**Sources**: [Scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting),
[activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab),
[tabs permissions](https://developer.chrome.com/docs/extensions/reference/api/tabs#permissions),
[resource exposure](https://developer.chrome.com/docs/extensions/reference/manifest/web-accessible-resources).

## 8. Ordering, durability, and recovery

**Decision**: The inviter remains the fixed sequencer; do not elect a replacement while
alone. Batch up to 128 cell changes. Use one revision in flight and a durable
prepare/commit/ack exchange, specified in the peer contract. Keep the latest committed
snapshot, at most one prepared snapshot, and per-actor deduplication watermarks.

**Rationale**: A single order resolves same-pixel conflicts without a CRDT or unbounded
history. Commit and local delivery knowledge are distinct: a lost final acknowledgment
must not erase a durable commit. Recovery selects the latest valid committed revision,
requires matching hashes on both peers, fences the old generation, and only then unlocks.
Prepared-only work can be discarded with notice. This is an application design decision
for trusted clients, not a claim of Byzantine consensus or simultaneous atomic confirmation.

**Alternatives considered**: Timestamp last-write-wins relies on clock behavior; CRDTs
add unnecessary surface for a tiny fixed canvas; rolling back to the last locally seen
ack loses confirmed work when the final ack was lost.

## 9. Bounds and presence

**Decision**: Use JSON messages with a 16 KiB maximum for peer data, 64 KiB for SDP,
128-cell batches, 512 pending cells per actor, and explicit transport backpressure.
Send fresh nonce heartbeats every second. Both RTC proof and service authorization
expire within five seconds, using monotonic elapsed time while running. Stop automatic
recovery at 30 seconds; retain recovery state for at most ten minutes.

**Rationale**: An open transport does not prove current readiness. Recheck deadlines
before every edit and after suspension; do not rely solely on delayed browser timers.
All snapshot, proposal, rate, and queue limits are defined in the contracts.

**Sources**: [Data channels](https://webrtc.org/getting-started/data-channels/),
[W3C RTCDataChannel](https://www.w3.org/TR/webrtc/#rtcdatachannel).

## 10. Toolchain and verification

**Decision**: Use TypeScript 6.0.x with strict checks, ES2022 output, npm workspaces,
esbuild, Node's test runner, and Playwright. Keep UI framework-free. Pin exact dependency
patch versions in the implementation lockfile. Only `ws` is required as a server runtime
package; browser networking and rendering use native APIs.

**Rationale**: A small shared typed protocol and explicit state reducer remain reviewable.
Use Playwright's bundled Chromium with separate persistent profiles for automated extension
checks, then validate unpacked builds manually in stable Chrome on two real computers and
different networks. Browser request mocking does not simulate WebRTC UDP failures.

**Alternatives considered**: A large UI framework or WebRTC wrapper adds code without
solving a current need. A same-machine browser test cannot establish internet reachability.

**Sources**: [TypeScript 6.0](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html),
[esbuild](https://esbuild.github.io/getting-started/),
[Playwright extensions](https://playwright.dev/docs/chrome-extensions).
