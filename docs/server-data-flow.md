# WSS data flow and authority

The worker owns one pending admission or selected membership. The popup creates/joins, copies a private invitation only on an explicit action, exposes truthful status and cancels/leaves independently of its lifetime. Invitation/member credentials remain in trusted extension contexts and fixed private IndexedDB keys. Legacy data is atomically purged before any new participation; only installation identity and local preferences survive. No old canvas/key is uploaded.

```mermaid
flowchart LR
  Popup[Trusted popup] -->|finite native requests| Worker[Extension worker]
  Page[Authorized isolated shell] -->|position and view mounting| Worker
  Overlay[Bound extension canvas] -->|validated local cells| Worker
  Worker -->|fixed WSS endpoint| Service[Room service]
  Service -->|transactional current state| SQLite[(Private bounded SQLite)]
  Service <-->|independent WSS membership| Partner[Partner worker]
  Worker -->|accepted and confirmed pixels| Overlay
```

The page has no extension-service endpoint credentials. Its isolated shell owns only placement and one-use mounting. Actual native sender/document identity and expiring leases bind the child canvas to the current granted normal-window document. Browser events retire obsolete views before new authority. Page-created frames/messages cannot gain those capabilities. Color and position stay local; remote messages cannot invoke browser APIs or alter settings. Permission requests require trusted local controls.

Every service frame is bounded UTF-8 text with an exact closed schema and directional sequence number. Unknown types/fields, malformed numbers, duplicate/prototype keys and invalid capabilities fail before effects. Bounded semantic digests suppress exact duplicates and reject altered repeats. No frame contains executable commands, URLs or generic storage keys. The single build-time WSS destination is independent of invitation input.

Create preparation binds a short-lived signed grant to one request and fresh process generation. Commit atomically consumes its creation authorization. A missing committed room cannot be silently recreated. One single-use five-minute, six-character bearer invitation selects the first eligible other installation; two independent private member tokens authorize subsequent access. Origin is an extra gate, not room authentication or proof of a person's identity. A separate bounded control socket authenticates either member's Leave even when ordinary work is full.

Initial snapshots must be applied before both current connections answer a pinned paired challenge. Connected means fresh correlated proof, not an open socket. Proof expires at its original five-second issuance deadline; only fresh mutual contact renews ten-minute recovery. Lone activity, retries, reads and repeated answers cannot renew it. Restarts preserve membership/head/receipts but require new synchronization and volatile proof.

The service serializes accepted changes in one global revision order. Each member can have one unconfirmed receipt. The common applied prefix advances shared confirmation; raw service acceptance remains visually pending. The worker reserves an operation durably before dispatch and reconciles uncertain outcomes before allocating another counter. Timed retries and asynchronous callbacks are fenced to their owning attempt/socket. Unsent previews are discarded/explained after loss; no solo/offline queue is admitted.

Either member's acknowledged Leave deletes the current service room and revokes both. Local Leave clears managed authority first, even offline. An unreachable service result remains unconfirmed and expires under its unchanged deadline. Fixed bounded non-content replay markers prevent resurrection; terminal output clears cached canvas/invitation results without reusing wire numbers. Expired/corrupt storage is never served as valid state. No drawing history/export/backup is managed by the app. Host exclusions and forensic limits are in [operations](server-operations.md).

WSS encrypts transport to a trusted content-processing service; it does not hide drawings or addresses from its operator. External invitations/messages/clipboard copies are outside managed deletion. Reports contain only fixed error enums and aggregate counts/timings; no raw exception/payload/DOM diagnostics or CI artifacts are retained.


Invitation generation uses cryptographic random bytes with rejection sampling over A–Z
and 0–9. The six-character code is hashed as SHA256 of compact JSON
`[2,"invitation",code]`; the first16 digest bytes, encoded as canonical base64url, locate
the room without adding a lookup message. Room IDs are public locators, not access tokens.
Creation rejects locator collisions against rooms, prepare records and end markers; a
failed reservation has no room effects and allows a new Create action. The service
retains only the code hash; the creator retains the code in its trusted local journal.
The guest normalizes outer ASCII whitespace and lowercase input, then sends the exact
uppercase code in the existing room.join schema over WSS. Member tokens remain32 random
bytes and are independent of this shorter, lower-entropy bearer code.

Creation preparation and every new join share a service-wide16-attempt burst budget
replenishing at one attempt per second, before admission or room effects; new sockets/sources cannot reset it. Exact
frame duplicates use the cached result. Existing per-source opening limits and local
five-invalid-joins/minute controls remain. Preparation is included because collision rejection could otherwise reveal guessed codes.
Resume, drawing and reserved Leave do not
consume the code budget. Exhaustion returns correlated RATE_LIMITED and closes only the
unadmitted socket. A short code is guessable in principle; this is bounded online
admission, not account authentication or verified partner identity.


Site permission is requested in the popup's trusted button click through
`chrome.permissions.request`, synchronously before any await or runtime round trip.
The `activeTab` permission lets that explicitly invoked popup determine the active
HTTP(S) site's origin without the broad `tabs` permission. Only the displayed origin's
host pattern is requested; the origin remains local and is not stored/sent to the room
service. Temporary activeTab authority alone never mounts the overlay: worker discovery
still requires persistent optional host permission and the current native document.
The worker's finite `site.requestAccess` command only verifies permission and mounts;
it cannot grant permission. Restricted/incognito/non-normal contexts stay unavailable.
Denial/failure remains visible across polling and never changes room membership.


Permission-target discovery uses the popup's own current browser window, even while
that window reports unfocused. It never substitutes another last-focused window. This
local selection is not overlay authority: the background continues to require a focused
normal window, persistent site permission and a current native document before mounting.
A popup loaded from updated files also detects a still-installed manifest without
activeTab and explains that Chrome must reload the extension's permissions.


The popup's first control stores `canvasEnabled` as a fixed trusted-local Boolean,
separately from room records and position/color. Only two finite popup-only commands can
read/set it; no page/overlay/service message can change it. Off revokes shell/child leases
and prevents all automatic/forced mounts before and after asynchronous discovery. Hidden
views need no document-identity script injection. On performs the usual current-document
and persistent-host checks. Focus, tab, navigation, reopen and restart do not reset Off.
The worker continues the existing room synchronization/recovery path while the view is
hidden. Corrupt display configuration fails hidden without blocking popup Leave.
The square shell renders one continuous frame and joined edge/corner hit areas; the
canvas has no visible branding or Leave control. Leave authorization is popup-only.
