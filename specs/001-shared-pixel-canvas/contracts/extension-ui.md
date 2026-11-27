# Extension Runtime and UI Contract v1

## Trust Boundaries and Surfaces

| Surface | Allowed responsibilities | Never receives |
| --- | --- | --- |
| Trusted popup | Consent, complete offer/reply copy/paste, manual resume, fingerprints, status, Leave | Page contents or history |
| Service worker | Permission, active-view routing, storage broker, mount/command authorization | Unnecessary page URL/title data |
| Offscreen document | Native RTC, complete descriptions, certificate store, ordering/recovery | DOM/page content |
| Isolated content shell | Top-layer placement, edge dragging, mount bootstrap | Canvas arrays, complete pairing codes, session certificate |
| Extension-origin overlay frame | Canvas/palette, status, movement affordances, Retry/Leave intents | Complete pairing codes or session certificate |
| Host page | Normal page behavior, outer shell visibility | Cross-origin canvas DOM/data or privileged commands |

The host page can hide, remove, or imitate the shell; do not claim control of a hostile
page's appearance. Popup status is the independent trusted reference. Only locally bundled
scripts execute. No `window.eval`, arbitrary HTML injection, remote code, external runtime
command handlers, or general host-page message bridge is allowed.

## Permissions and Resource Contract

Required extension permissions: `offscreen`, `storage`, `scripting`. No signaling-origin
host grant is needed. Offer HTTP/HTTPS origins as optional host
permissions for overlay injection after explaining that tab following works only on granted
sites. Never request `tabs`, history, camera, microphone, or debugger permissions just for
this feature. Do not read or transmit tab URL/title fields in session messages.

Expose only the overlay HTML and its required bundled assets as web-accessible resources;
popup, offscreen entry, source maps, and credentials are not exposed. Use a script-only
extension CSP with no remote execution, script sources restricted to self, and network
application fetch/WebSocket connections disabled (`connect-src 'none'`, with browser tests
confirming native WebRTC remains functional). CSP is not claimed to enforce the STUN
allowlist: code/configuration must fix that endpoint and reject ICE-server input.
The embeddable overlay must not use
`frame-ancestors self/none`, which would block the required page embedding. In v1 use the
canonical `runtime.getURL` resource origin, without dynamic aliases, to keep sender/origin
validation explicit. Dynamic URLs are a future fingerprinting mitigation, not authorization.
Normal web pages may instantiate an unprivileged copy of the entry frame.

## Mount and Active-View Authorization

1. The worker registers the legitimate top-frame content-script sender using actual
   `sender.id`, tab ID, frame ID 0, and parent document ID. Verify a granted supported site
   without forwarding or storing its browsing URL. Reject page or external senders.
2. For the currently focused supported top document only, the worker creates a random
   256-bit single-use mount capability, bound to that parent document and expiring in
   five seconds. The isolated script keeps it only in its own execution context.
3. The shell creates the frame and retains that exact element/child Window reference.
   Send the bootstrap capability directly to the child with `postMessage` using the exact
   extension target origin; never broadcast, use `*`, or place it in a URL/DOM attribute.
4. The frame accepts only the bootstrap shape and calls runtime `view.mount` with the
   capability. The worker validates the actual child sender extension origin, tab and
   frame/document identity, active window/tab, and the unconsumed capability bound to
   the registered frame-0 document; then consumes it and binds the child to the lease.
   Chrome does not supply parent-document ancestry in MessageSender: proof of the parent
   binding comes from the capability delivered by the registered shell to its retained
   child Window. No additional frame-tree inspection API is assumed.
5. Only the authenticated child runtime channel receives pixels/status and may submit
   drawing/control intents. Any additional frame, reused capability, stale document,
   background tab, or wrong sender is denied without data.

Child-side origin checks alone cannot authenticate the host parent. Authority comes from
the one-time capability and worker-side binding, not from a claimed payload tab/frame ID.
The frame's bootstrap handler accepts no other page messages. Closing/changing the tab,
focus, document, or mount invalidates the lease. The worker renews the five-second lease
only for the current view. The child locally covers/locks on lease expiry even if a
revocation notification is delayed, and requests fresh state before reactivation.

## Runtime Message Contract

All runtime messages have `{v: 1, type, requestId, payload}` with exact-field validation.
Worker authorization derives context from Chrome's sender, not caller-supplied IDs.
Offscreen and popup URLs are exact local entries; overlay frames additionally need the
active-view lease. Limit ordinary control messages to 4 KiB and snapshot views to 16 KiB.
Only exact popup/offscreen endpoints may exchange a bounded 96 KiB encoded manual code
(or decoded data bounded by the pairing contract); ordinary page/shell messages cannot.
Certificates and sensitive session state use one native IndexedDB transactional store;
certificate objects are never runtime JSON payloads. The worker may coordinate expiry
purge but never exposes generic database operations to a page or unbound frame.

| Message | Authorized sender → owner | Effect |
| --- | --- | --- |
| `pair.create`, `pair.acceptOffer`, `pair.acceptReply`, `pair.cancel` | Popup → coordinator through worker | Complete descriptions only after consent; never forward codes to shell/overlay. |
| `pair.resumeOffer`, `pair.resumeReply` | Popup → coordinator through worker | Reuse unexpired paired identity, pinned certificates and fresh generation; never silently create a different peer. |
| `view.register`, `view.mount` | Registered shell / child → worker | Complete the gated mount; no pixels before authorization. |
| `view.renew`, `view.detach` | Bound child → worker | Renew only current active lease or revoke it. |
| `draw.propose` | Bound active child → coordinator | Validate generation, lease, readiness, actor counter, batch and rate bounds. |
| `preferences.set` | Bound active child or registered shell → worker | Position or selected palette index only; no peer update. |
| `session.retry`, `session.leave` | Popup or bound active child → coordinator | Retry existing viable path or open trusted manual-resume controls; Leave purges local state immediately. |
| `preferences.read`, `preferences.commit` | Bound local popup/overlay controls; registered shell for position only → worker | Typed local preference operations; no RTC-originated writes or arbitrary keys/session reads. |
| `view.state` | Worker/coordinator → bound child or popup | Typed CanvasSnapshot/CanvasDiff and locally derived status/error enums with fixed English copy; no raw peer objects or strings. |

Do not let a content shell submit drawing, pairing, identity reads, arbitrary storage,
or network requests. Complete codes may only be pasted in the popup. Copy is a separate
user gesture after asynchronous gathering, with selectable-text fallback; never poll or
read the clipboard automatically or add clipboard privileges for background access.
Sanitize error codes before display. UI controls use text content rather than inserting HTML.

## Remote Input Is Never an Internal Command

The offscreen document handles hostile RTC bytes despite being an internal runtime sender.
Require this data path: bounded decoder → finite peer schema/role/phase validator → pure
protocol reducer → typed CanvasDiff/SessionStatus/current-session persistence effects.
Only that validated output may enter view.state. Internal sender checks alone are insufficient.
CanvasSnapshot is exactly 4,096 validated palette indices for initial/returning views;
CanvasDiff contains bounded validated cell changes. Both are at most 16 KiB locally and
contain no certificate, code, arbitrary property map or executable markup.

The RTC and runtime allowlists are separate. Do not construct runtime `type` or payloads
from peer fields. A connected peer cannot invoke pair.*, view.*, preferences.*, storage,
certificate export, permission requests, clipboard, navigation, tab actions, arbitrary
fetches or browser APIs. Valid peer Leave may clear only its current locally selected
session through a fixed lifecycle handler; remote keys never select arbitrary storage.

Page integration handles only locally initiated overlay mount/move/removal and its own
controls. It does not read or modify unrelated page content or receive peer-controlled
selectors, HTML, script or placement values. Chrome's site permission technically permits
broader DOM access; reviewed code and isolated routing enforce the canvas-only behavior.

Status is computed locally from validated phase, stored state and fresh heartbeat proof.
A peer's ready/hash/ACK is insufficient by itself; no peer-supplied status label, error text,
HTML or instruction appears in UI. Local preferences require bound local-event provenance;
an offscreen request cannot reclassify a peer effect as a user action.

After successful pairing, test hostile peer frames containing internal command names,
selectors/HTML/code, preference changes, URLs, browser/storage/permission requests, fake
Connected states, oversized snapshots and floods. Observe unchanged unrelated page DOM,
local placement/color, permissions, clipboard and storage, with only bounded rejection,
canvas/session effects or termination. A valid all-pixel edit is within the peer's allowed
capability even if unwanted; the local user can Leave.

## Drawing, Placement, and Accessibility

- Canvas backing grid is 64 × 64, visually 256 × 256 CSS pixels, with image smoothing off
  and crisp pixel scaling. Map pointer coordinates from the current drawing-area bounds;
  never assume device pixel ratio or browser zoom is 1.
- Interpolate traversed grid cells between pointer samples; clip at bounds. Pointer capture
  ends on release, cancellation, focus loss, lock, or active-view change. Never paint a
  synthetic gesture from host-page messages.
- Bottom palette has eight named colors with accessible buttons, selected indication,
  `aria-pressed`, and keyboard focus. White paints blank color. Pending pixels get a
  distinct overlay/outline and text such as “Sending changes”; clear only on confirmation.
- All four outer edge handles are visible and distinct from drawing/palette controls.
  A non-modal manual-popover top-layer shell uses fixed viewport coordinates, explicit
  margins/insets and no blocking backdrop. Dragging moves the shell without resizing.
- Save normalized local placement, clamp after drag/viewport/zoom changes, preserve it
  across tabs, and use a compact status/open control when the full overlay cannot fit.
  Scroll never changes the viewport position. Do not prevent normal page interaction
  outside shell controls or accidentally select text/click through while dragging.
- Popup, palette, Retry, Leave, pairing and compact controls have accessible names,
  visible focus and keyboard access. Status updates use a polite live region; distinguish
  states with text as well as color. Full keyboard pixel painting is outside v1.

## User-Visible Connection States

| State | Drawing/palette | Required explanation/action |
| --- | --- | --- |
| Not connected | Covered / disabled | Connect with a partner; open trusted pairing controls. |
| Waiting for partner / reply | Covered / disabled | Copy offer or reply, share by the chosen method, paste the matching reply, remaining maximum lifetime, Cancel. |
| Preparing offer / reply | Covered / disabled | Gathering complete connection information, at most 30 seconds; no partial code as ready. |
| Connecting | Covered / disabled | Attempt in progress, Cancel/Leave; no readiness claim. |
| Synchronizing | Covered / disabled | Restoring the shared drawing; no empty-canvas substitute. |
| Connected | Enabled only with fresh peer proof and active-view lease | Partner connected; pending work separately labeled. |
| Reconnecting | Covered / disabled | Trying the existing path; if new negotiation is needed, open manual recovery-code exchange. |
| Error | Covered / disabled | Safe known cause or acknowledged uncertainty; Retry/Leave or fresh pairing. |

Unsupported pages display no overlay; popup explains the restriction and actual session
state. STUN-only negotiation failure explains that the current networks could not establish
a direct connection, suggests retrying or another network, and never silently falls back
to TURN or a drawing relay. Before pairing, disclose direct address sharing, signaling/STUN
metadata, user-chosen code exchange, external-copy retention, and ten-minute local recovery
retention. Explain that encryption does not verify a person or hide connection addresses.
No account, private-channel check or independent identity-verification step gates pairing.
STUN does not carry invitations or identify the partner.

On offline Leave, report “Disconnected here; your partner may retain recovery data until
their timeout.” Do not report remote deletion without a received acknowledgment or invent
a server-side cleanup query. Tell users that copied codes in external conversations or
clipboards cannot be erased by the extension. A lost session certificate or changed peer
fingerprint requires fresh pairing; do not silently weaken authentication to make Retry work.
