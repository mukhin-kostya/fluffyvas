# Feature Specification: Shared Pixel Canvas

**Feature Branch**: Not created; this specification is independent of the current `main` branch.

**Created**: 2026-11-28

**Status**: Draft — ready for planning

**Input**: User description, translated into English: "Develop FluffyVas, a browser
extension for interaction and support between two people. A small canvas is embedded
in the page and follows the user across tabs. Users drag it by its edges; its position
stays fixed while scrolling. A bottom color palette lets users draw pixels. Extensions
on two computers connect and share one canvas, with changes visible to both people.
The canvas cannot be used alone: access opens only after connecting."

## Clarifications

### Session 2026-11-28

- Q: If website access is denied or revoked while two people are connected, should FluffyVas keep their session or end it? → A: Keep the connection and drawing. Remove the overlay from that site, explain the missing permission in the popup, and request access again only on user action.
- Q: After three attempts to create a connection code or five invalid pasted codes in a minute, when should retries become available again? → A: Use separate rolling 60-second windows for code-generation attempts and invalid imports. Retry the affected action when its oldest counted attempt leaves the window; closing the popup does not reset the counters.
- Q: If a connected peer sends malformed messages or exceeds incoming message limits, should FluffyVas disconnect or reject the input while staying connected? → A: Disconnect immediately, lock drawing, preserve the confirmed canvas for the existing ten-minute recovery window, and require explicit Retry. Valid duplicate messages handled by the protocol do not count as violations.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pair Without Hosted Infrastructure (Priority: P1)

As a person seeking connection, I can send my partner a complete connection message,
receive their reply and import it to unlock our shared canvas. FluffyVas requires no
hosted application service or paid connectivity fallback. Drawing alone is unavailable.

**Why this priority**: A live two-person connection is the prerequisite for all drawing;
manual pairing makes it possible without application infrastructure costs.

**Independent Test**: On two computers, share an offer using a user-chosen method,
generate and return a reply, and import it on the first computer. Confirm both stay
locked until the selected WebRTC connection is established and synchronized. Repeat without a partner and with
an additional installation; neither may obtain access outside the selected session.

**Acceptance Scenarios**:

1. **Given** no active session, **When** extension controls open, **Then** they explain
   that a partner is required and offer Create connection message or Paste partner's message.
2. **Given** a generated offer, **When** the other participant pastes and accepts it,
   **Then** they receive a complete reply to send back and stay locked while waiting
   for the inviter to import it.
3. **Given** the inviter imports the matching selected reply, **When** both participants
   complete native transport checks and synchronize, **Then** both show Connected and
   the same blank canvas, without a login or human-identity-verification step.
4. **Given** an invalid, locally cancelled, used or expired invitation, **When** its owner
   receives a reply, **Then** it is rejected with an explanation and a fresh-pairing action.
   A remote copy cannot query global invitation status; it may only learn failure when
   the original owner refuses or the attempt expires.
5. **Given** a session already has its selected partner, **When** a third installation
   produces another reply, **Then** it cannot replace the selected peer or read the drawing.
6. **Given** either participant selects Leave, **When** local handling completes, **Then**
   local drawing and session material are cleared immediately. A reachable partner is
   notified and clears; an unreachable partner locks on proof expiry and later clears
   on its own retention deadline. The interface does not claim remote deletion without notice.
7. **Given** the native pending connection fails before the user finishes sending codes,
   **When** the extension detects failure, **Then** it invalidates that code and offers
   regeneration rather than presenting an unusable invitation as ready.

---

### User Story 2 - Draw Together on One Pixel Canvas (Priority: P1)

As either connected participant, I can select a color from the bottom palette and
paint pixels so that my partner and I see one shared drawing.

**Why this priority**: Shared drawing is the core interaction that provides connection
and support without requiring words.

**Independent Test**: In an established two-person session, draw from either computer,
then draw simultaneously on separate and identical pixels. Compare both final canvases.

**Acceptance Scenarios**:

1. **Given** both participants are Connected, **When** one selects a palette color and
   clicks a pixel, **Then** that pixel changes to the selected color on both canvases.
2. **Given** a selected color, **When** a participant drags across the drawing area,
   **Then** the stroke colors every grid cell crossed by the pointer path without gaps,
   does not move the overlay, and never paints outside the grid.
3. **Given** simultaneous drawing on different pixels, **When** both changes are accepted,
   **Then** both canvases retain both changes.
4. **Given** conflicting colors for the same pixel, **When** the changes settle,
   **Then** both canvases show the same winning color under one consistent session order.
5. **Given** a local change has not been confirmed, **When** it is displayed locally,
   **Then** its pending status is visible and it is not described as delivered.

---

### User Story 3 - Keep the Canvas Nearby Across Tabs (Priority: P2)

As a connected participant, I can browse normally while my canvas follows me to the
active supported tab without losing the drawing, color selection, or connection.

**Why this priority**: The shared space needs to stay available during ordinary browsing.

**Independent Test**: With a known shared drawing, switch between supported tabs, navigate,
reload, and visit an unsupported page while the partner continues drawing.

**Acceptance Scenarios**:

1. **Given** a connected canvas in one supported tab, **When** the user activates another,
   **Then** the overlay appears there at the user's saved position with the same drawing,
   selected color, and session; pairing is not repeated.
2. **Given** a tab is reloaded or navigates to another supported page, **When** that page
   becomes usable, **Then** the overlay returns without resetting the session or drawing.
3. **Given** the user visits a page where overlays are unavailable, **When** they open
   extension controls, **Then** those controls explain the limitation and show the actual
   session status and Leave action; the page itself remains unchanged.
4. **Given** the partner draws while the user is on an unsupported page, **When** the user
   returns to a supported tab, **Then** the latest shared drawing appears before editing
   is enabled, provided both participants remain connected.
5. **Given** several tabs were previously active, **When** a session ends or loses its
   connection, **Then** none of their overlays can continue submitting drawing changes.
6. **Given** a live shared session, **When** site access is denied or revoked, **Then**
   the connection and shared drawing remain, that site has no overlay or drawing access,
   and the popup explains the missing permission without prompting again automatically.
   On a grantable site, the user may explicitly request access again; after a grant, the
   overlay returns with current shared state and fresh readiness before editing.

---

### User Story 4 - Move the Canvas Without Moving the Drawing (Priority: P2)

As a participant, I can grab the overlay's edges to place it somewhere comfortable,
while scrolling the page leaves the overlay in the same viewport position.

**Why this priority**: The canvas must coexist with the page rather than obstruct browsing.

**Independent Test**: Drag each edge, scroll the underlying page, resize the window,
and switch tabs; measure the overlay position and inspect unchanged pixel contents.

**Acceptance Scenarios**:

1. **Given** a visible overlay, **When** the user drags any of its four edge handles,
   **Then** the entire overlay moves without painting or changing its size.
2. **Given** a placed overlay, **When** the user scrolls vertically or horizontally,
   **Then** the overlay remains at the same viewport coordinates.
3. **Given** an overlay dragged toward a viewport boundary or a smaller viewport,
   **When** placement completes, **Then** it is kept within the available area so that
   drawing controls, status, and a movement handle remain reachable.
4. **Given** the user changes placement, **When** the partner looks at their own overlay,
   **Then** the partner's placement is unchanged.
5. **Given** the pointer leaves an edge handle during dragging, **When** it is released,
   **Then** movement stops and a subsequent drawing gesture works normally.

---

### User Story 5 - Understand and Recover from Disconnection (Priority: P1)

As either participant, I can tell whether my partner is actually reachable, understand
why drawing is locked, and recover without silently losing confirmed work.

**Why this priority**: Drawing alone or falsely reporting a connection violates the
product's central rule and undermines trust.

**Independent Test**: In an active session, interrupt either computer's connectivity,
restore it, interrupt the connection during a stroke, and test an unavailable discovery path.

**Acceptance Scenarios**:

1. **Given** an active session, **When** no unexpired partner-reachability proof remains,
   **Then** the local extension leaves Connected and locks canvas interaction with a text
   explanation. Each proof expires no later than five seconds after its challenge was
   sent; a late response cannot extend that deadline.
2. **Given** a disconnected or recovering session, **When** the user tries to draw,
   **Then** no pixels are accepted or queued for later delivery; pairing and recovery
   controls remain usable while drawing and palette controls are locked.
3. **Given** both participants return within the recovery window, **When** the last
   confirmed drawing is restored consistently to both, **Then** Connected returns and
   drawing unlocks without duplication or conflicting final canvases.
4. **Given** a stroke was pending at disconnection, **When** recovery completes,
   **Then** both show the agreed confirmed drawing and explain if unconfirmed changes
   were discarded rather than claiming they were delivered.
5. **Given** recovery has not succeeded within 30 seconds, **When** automatic attempts
   stop, **Then** the interface shows an actionable error with Retry and Leave controls.
6. **Given** the recovery window expires or the local participant has left, **When** they retry,
   **Then** the old session cannot resume and a new invitation is required.
7. **Given** the previous direct path or its session state cannot safely recover
   automatically, **When** users choose to resume within the recovery window, **Then**
   they exchange new complete connection
   messages and reauthenticate the same original participants before restoring work.
8. **Given** expired or ended local session state, missing identity material or a different
   peer identity, **When** resume is attempted, **Then** the canvas stays locked and fresh
   pairing is required; a copied code cannot recreate an ended local session.
9. **Given** a connected peer sends malformed, unauthorized or oversized messages, or
   exceeds incoming message limits, **When** the violation is detected, **Then** the
   receiving extension immediately closes the connection, leaves Connected, locks drawing
   and shows an understandable protocol-error message with Retry and Leave. It applies
   none of the invalid input's requested effects, preserves the last confirmed canvas
   within the existing recovery deadline, and starts no automatic reconnection. Explicit
   Retry must restore original-peer identity, synchronized state and fresh readiness
   before editing. Valid protocol duplicates cause no repeated effects or disconnection.

---

### Edge Cases

- Incoming protocol violations or floods versus valid protocol duplicates; explicit
  Retry after a violation; confirmed-work retention without extending recovery expiry.
- Rate-limit boundaries: a counted event exactly 60 seconds old, repeated attempts
  during a wait, separate counters for the two actions, and popup closure/reopening.
- Invalid, guessed, expired, cancelled, or reused invitations; simultaneous join attempts;
  joining one's own invitation from the same installation; a third participant.
- Simultaneous writes to one pixel; repeated or reordered updates; updates belonging
  to an ended session; changes still pending when either participant leaves.
- Network loss during pairing, synchronization, or a stroke; discovery failure;
  ended or expired local sessions; one browser closing or suspending its background work.
- Rapid tab switching, navigation, page reloads, page zoom, multiple browser windows,
  and unsupported pages; stale overlays must never create additional participants.
- Page styles or pointer handlers interfering with the overlay; drawing or moving
  must not select page text, activate underlying links, or scroll the page accidentally.
- Viewport resize and saved positions outside the visible area. If the normal overlay
  cannot fit, a compact control with status and a way to reopen it must remain reachable.
- Pointer release outside the overlay, touchpad scroll during a stroke, and accidental
  movement gestures over the palette; each gesture has exactly one effect.
- Invalid coordinates or colors, oversized or unauthorized updates, and hostile page
  attempts to read session credentials or issue drawing commands.

## Requirements *(mandatory)*

### Functional Requirements

#### Pairing and Session Access

- **FR-001**: Users MUST be able to create/copy a complete connection offer, paste a
  partner's offer, generate/copy its reply, and explicitly import the selected reply.
  Users choose the sharing method outside FluffyVas; the extension MUST NOT require an
  account, authenticated private channel or independent human-identity verification, send
  messages on users' behalf, or require hosted application infrastructure.
- **FR-002**: An invitation MUST expire within ten minutes and admit at most one selected
  other installation. Its owner MUST locally reject additional answers after selection,
  cancellation, replacement or expiry. No global status lookup is promised. Native
  connection failure MUST invalidate unusable codes even before their maximum lifetime.
- **FR-003**: Drawing MUST require exactly two distinct participating installations.
  A third answer MUST NOT replace an occupied peer, and self-pairing MUST be rejected.
  Code possession or a matching public identifier alone MUST NOT authorize canvas access.
- **FR-004**: A fresh established session MUST start with a blank grid. Neither side
  may open or edit its drawing surface before native WebRTC transport checks complete and
  both are mutually reachable and synchronized. Pairing selects connection keys, not a
  verified human identity; resumption MUST preserve the original connection-key continuity.
  Every connected participant MUST remain untrusted for application input.
- **FR-005**: Either participant MUST be able to leave at any time, end local access,
  delete local session material and prevent local resumption immediately. Send peer notice
  when reachable. An unreachable peer locks on readiness expiry and clears its own data
  at the original recovery deadline or next activation. There is no global revocation
  service and the interface MUST NOT claim an unreachable peer has already deleted data.

#### Canvas and Drawing

- **FR-006**: The extension MUST present a small shared pixel canvas above supported
  page content, with a color palette below it, readable connection status, and Leave.
- **FR-007**: Users MUST be able to choose a palette color by its control, see which
  color is selected, and paint through single-pixel clicks and continuous pointer strokes.
  Selecting a color MUST NOT modify pixels or change the partner's selected color.
- **FR-008**: Accepted pixel changes from either participant MUST reach the other
  participant without manual refresh. Concurrent changes to different pixels MUST survive;
  conflicting changes to one pixel MUST converge under the same session ordering.
- **FR-009**: Pending local changes MUST be visibly distinguished from confirmed work.
  Repeated delivery MUST NOT duplicate an action or revert a newer accepted pixel change.
- **FR-010**: Drawing MUST affect only valid grid cells. Dragging a border MUST move
  the overlay; interacting with palette or session controls MUST neither paint nor move it.

#### Placement and Browsing

- **FR-011**: All four overlay edges MUST provide discernible drag handles. Dragging
  MUST move the overlay without resizing it or changing the shared drawing.
- **FR-012**: Page scrolling MUST NOT change the overlay's viewport position. After
  dragging or resizing the viewport, usable controls MUST remain within the visible area;
  a compact control MUST replace the normal overlay when it cannot fit.
- **FR-013**: Placement and selected color MUST be local preferences, shared across the
  user's tabs and retained until reset or extension removal, without affecting the partner.
  The page shell may change position only; bound local controls may change position and
  color. A remote participant MUST NOT change either preference.
- **FR-014**: The overlay MUST follow the active supported tab in the user's focused
  normal browser window, preserving session identity and confirmed pixels. Background tabs
  and other windows MUST NOT create extra participants or accept concurrent local input.
- **FR-015**: Switching tabs, navigating, and reloading supported pages MUST NOT by
  themselves end or restart the session. Returning views MUST refresh from current shared
  state before enabling input; obsolete views MUST lose editing authority.
- **FR-016**: Unsupported or ungranted pages MUST remain unmodified by the extension.
  Denied or revoked site access MUST remove that site's overlay and editing authority
  without ending the shared session or clearing its drawing. The popup MUST explain
  missing permission separately from actual connection status and expose Leave and
  applicable pairing/recovery controls. Returning to a granted supported page, or gaining
  access through explicit user action, MUST restore current shared state with fresh
  readiness before editing; site access alone MUST NOT require pairing again.
- **FR-017**: Overlay interactions MUST NOT activate underlying page controls, paint
  outside the overlay, or leave dragging or drawing active after pointer release or loss
  of focus. Page appearance and normal interaction outside the overlay MUST be preserved.

#### Connection States and Recovery

- **FR-018**: Users MUST see distinct text states for Not connected, Waiting for partner,
  Connecting, Synchronizing, Connected, Reconnecting, and Error, with an appropriate next
  action. Connected MUST require the readiness conditions in FR-004, rather than merely
  a connection attempt or an open communication channel.
- **FR-019**: Each proof of partner reachability MUST expire no later than five seconds
  after local issuance of the challenge it answers; receiving a late response MUST NOT
  extend that challenge's deadline. Without a newer unexpired proof, readiness MUST expire.
  Detected loss or expired readiness MUST immediately leave Connected, lock drawing and
  the palette, end any stroke, and cover the canvas with an explanation. Readiness MUST
  be checked before each edit and after suspension, and renewed before a returning tab
  can edit.
- **FR-020**: Unconnected, waiting, connecting, synchronizing, recovering, and failed
  states MUST NOT accept drawing or accumulate an offline drawing queue. Controls needed
  for pairing, recovery, moving the locked overlay, and leaving MUST remain available.
- **FR-021**: Offer/reply preparation MUST produce a complete copyable result or
  actionable failure within 30 seconds. Human handoff MUST have a separate waiting state,
  capped by invitation/recovery expiry and native connection viability. Inviter connection
  work after reply import, guest authentication/sync after channel establishment, and
  automatic recovery each have a 30-second maximum; failure offers Retry, manual exchange
  or Leave. Manual Retry MUST NOT create parallel negotiations or pretend discovery
  automatically delivers new connection messages.
- **FR-022**: A session interrupted without local Leave MAY resume for up to ten minutes
  after last established mutual contact. A surviving connection MAY recover automatically
  only when its original synchronization, confirmed-state continuity and message sequence
  remain provable with no unresolved transaction at interruption, and fresh reachability
  is confirmed during that recovery attempt. Otherwise require manual resume even if the
  network path is reachable. A protocol violation requires explicit Retry under FR-027;
  a new negotiation requires a fresh manual offer/reply exchange. Retain and restore the same
  confirmed drawing and original peer identities before unlocking; disclose discarded
  unconfirmed work. Old-generation updates MUST NOT apply. Local expiry across restart
  assumes a normally maintained device clock; detected rollback or unsafe state fails closed.
- **FR-023**: Expired/ended local access, missing identity or changed peer identity MUST
  lock interaction and require fresh pairing. Failure messages MUST distinguish code,
  identity, discovery and direct-connectivity problems when known, acknowledge unknown
  causes, and explain when manual exchange is required. No relay fallback is permitted.

#### Privacy, Security, and Accessibility

- **FR-024**: Only the selected two peers may use the session. Even a malicious connected
  peer MUST be limited to valid canvas pixel changes and the documented bounded session
  protocol. It MUST NOT control unrelated page DOM, local overlay position/color, permission
  grants, navigation, clipboard, arbitrary storage/network operations or browser APIs.
  Expired or ended local state MUST NOT be restored by an old code or unrelated session.
- **FR-025**: Before pairing completes, users MUST be told that pixel changes are shared
  with their partner and what recovery retention applies. Acceptance MUST require an
  explicit action. Page content, URLs, browsing history, and unrelated personal information
  MUST NOT be collected or transmitted for pairing or canvas synchronization.
- **FR-026**: Canvas data MUST use native encrypted WebRTC with transport validation
  enabled. Users MUST be told that peers/STUN see connection addresses, copied codes
  contain address/ICE metadata, and substituted codes may select a different peer. No
  verified-person or anonymity claim is permitted. The sharing method is their choice.
  Credentials MUST
  NOT appear in page-readable controls, URLs, user-facing errors, diagnostic logs, or
  telemetry. Untrusted pages MUST NOT be able to invoke privileged session actions.
- **FR-027**: Invalid, oversized, out-of-range, wrong-phase or obsolete-session input
  MUST apply none of its requested effects. Every message MUST pass finite schema/role/state
  validation before typed canvas/session effects are constructed. Unknown message types
  and additional fields MUST be rejected. Every exchanged message MUST carry a message
  number within its documented sender/connection or exchange scope; repeated delivery
  MUST NOT repeat an effect or renew readiness/retention. Message numbers MUST NOT replace
  durable drawing-operation identity during recovery. A connected peer's
  malformed, unauthorized, oversized or otherwise invalid protocol message, or incoming
  message-limit violation, MUST immediately close the connection and lock drawing and
  palette controls. Show an understandable protocol error with Retry and Leave; retain
  the last confirmed canvas under FR-022's existing ten-minute deadline without extending
  it. No automatic reconnection is permitted after this error: explicit Retry is required,
  with original-peer identity, synchronized state and fresh readiness restored before
  editing. Valid duplicates handled by the protocol MUST remain idempotent and MUST NOT
  trigger disconnection. Peer data MUST NOT become internal runtime commands, HTML/code,
  DOM selectors, arbitrary storage keys or network/browser actions. Floods MUST NOT cause
  unbounded application processing or queues; local outgoing backpressure is distinct from
  an incoming protocol violation and MUST NOT itself trigger this disconnect policy.
- **FR-028**: Leave MUST immediately remove local canvas, pending work, connection
  descriptions, session identity material and invitation data. A notified online partner
  MUST clear within five seconds; an unreachable partner MUST purge on its local recovery
  deadline or before UI on next activation. Expired pending codes MUST be removed locally.
  Only bounded non-secret replay IDs may remain after deletion, for at most ten minutes,
  to reject previously consumed/ended codes. They MUST NOT contain pixels or identity keys.
  No session content or credentials may enter logs, telemetry or app-managed backups.
  Copies users send through an external conversation or retain on their clipboard are
  outside extension deletion control; this limitation MUST be disclosed before pairing.
- **FR-029**: Pairing, session, palette, and recovery controls MUST have meaningful
  accessible names and keyboard access. Status and selected color MUST NOT depend on
  color alone; focus MUST remain visible. Full keyboard pixel painting is outside v1.
- **FR-030**: Browser permissions MUST be limited to documented feature needs; additional
  site access MUST be explained before being requested. After a denied or revoked grant,
  another request MUST occur only through an explicit user action on a grantable site;
  background retries and automatic repeat prompts are prohibited. Permission loss MUST
  NOT itself change peer connection or drawing retention. Readable status and instructions
  MUST use English in v1.
- **FR-031**: Connection messages MUST bind unpredictable invitation/session challenges
  to the selected connection key. Each installation MUST use separate rolling 60-second
  counters permitting at most three code-generation attempts and five invalid imports.
  An admitted generation attempt counts when it starts, including one that later fails;
  an import counts only when it is determined invalid. Once an action reaches its limit,
  further attempts of that action MUST wait until its oldest counted event leaves the
  window; events exactly 60 seconds old no longer count. Blocked attempts MUST NOT extend
  the wait or reset either counter. Counters are shared across tabs/popups, and closing
  or reopening the popup MUST NOT reset them. Show the remaining wait and keep the other
  action available when its own counter permits it, subject to the existing one-pending-
  negotiation rule. These limits MUST NOT disconnect an established pair. No global
  registry, per-IP admission service or hosted quota is required.

### Key Entities *(include if feature involves data)*

- **Participant**: One extension installation with session-specific access; at most one
  active or pending pairing per installation. Tabs are views, not separate participants.
- **Invitation and Reply**: Complete connection messages with selected connection-key data,
  expiry, challenge and a binding to the matching offer; one peer is selected locally.
- **Shared Session**: A pair of participants, access lifetime, connection readiness,
  last confirmed contact, and one shared drawing; ends on Leave or recovery expiry.
- **Shared Canvas**: A fixed pixel grid and the confirmed color of each pixel belonging
  to one session; both participants must converge on the same confirmed contents.
- **Pixel Change**: A participant's intended color for one grid cell, with session
  membership, ordering, and pending or confirmed status sufficient to resolve conflicts.
- **Local Overlay Preferences**: User-specific viewport placement and selected color;
  independent of the shared drawing and the partner's preferences.

## Success Criteria *(mandatory)*

### Measurable Outcomes

Convergence and remote-durability outcomes assume conforming implementations. Connected-peer
containment is tested against a malicious participant after successful pairing; encryption
or pairing alone does not prove honest remote storage, rendering or human identity.

- **SC-001**: At least 9 of 10 first-time user pairs can complete both manual message
  handoffs using in-extension guidance and exchange a first pixel within two minutes
  on a reachable direct path, without external instructions.
- **SC-002**: Across 100 attempts covering absent partners, invalid messages,
  synchronization in progress, disconnection, expiry, and ended local sessions, zero drawing
  actions are accepted while readiness conditions are unsatisfied.
- **SC-003**: With two online computers, at most 100 ms round-trip delay, no induced
  loss, and up to 100 changed pixels per second per participant, 95% of accepted pixel
  changes become visible to the partner within 500 ms and all within two seconds.
- **SC-004**: Across 100 simultaneous-drawing trials including same-pixel conflicts,
  both canvases match exactly within two seconds after accepted input stops.
- **SC-005**: Across 30 tab switches or supported-page reloads, the overlay becomes
  usable within one second after the destination page is ready, subject to renewed
  connection readiness, with no lost confirmed pixels or additional pairing.
- **SC-006**: Across 20 scroll trials, overlay displacement is at most one displayed
  pixel. Across drag, zoom, and resize trials, controls remain reachable and no pixel
  changes result from moving the overlay or selecting a color.
- **SC-007**: In every tested interruption, the overlay stops reporting Connected and
  disables drawing when no unexpired reachability proof remains. Measure each challenge's
  issuance, response receipt and proof expiry separately: a challenge issued at t=0 with
  its reply received at t=4 MUST expire by t=5, and without a newer valid proof drawing
  MUST be locked by t=5. Known loss locks immediately; after suspension expired readiness
  MUST lock before any edit. Every automated preparation/connection/recovery stage offers
  a result or next action within 30 seconds; human waiting is explicitly bounded by the
  remaining code/session lifetime.
- **SC-008**: Across 20 recoverable interruptions lasting less than ten minutes, including
  manual resume when replacement or state reconciliation is needed, both canvases restore
  identical confirmed work
  and original peer identity before unlocking; no repeated action is applied and any
  discarded unconfirmed work is disclosed. Missing identity/state remains locked.
- **SC-009**: In every connected-attacker case, forged internal commands, HTML/code, DOM
  selectors, arbitrary browser/storage/network actions, preference changes, fake status,
  invalid snapshots and floods produce zero effects outside bounded canvas/session handling.
  Unrelated page DOM, local placement/color, permissions and clipboard remain unchanged.
  Every detected incoming protocol/limit violation immediately closes the connection and
  locks drawing without changing confirmed pixels or extending retention. Recovery starts
  only after explicit Retry; valid protocol duplicates cause neither repeated effects nor
  disconnection. Unknown types/extra fields are rejected; repeated message numbers and
  retried drawing operations across recovery produce no duplicate effects. Local shell
  commands cannot change color, and remote input cannot change any local preference.
  Unselected peers/page frames obtain no canvas access; diagnostics contain no browsing
  data, logged canvas content or credentials.
- **SC-010**: In all lifecycle checks, local session storage and identity storage contain
  no session content or usable identity material after FR-028's deletion deadlines. A
  notified online partner clears within five seconds; inactive installations purge before
  UI on next activation. Old codes never resurrect ended local state. Runtime network and
  bundle inspection finds no application backend traffic, hosted signaling, WebSockets,
  relay fallback or server dependency.
- **SC-011**: At least 9 of 10 usability participants can distinguish Connected,
  waiting, and recovery states and identify the appropriate next action without help.
- **SC-012**: All non-drawing controls are usable with the keyboard and identifiable
  through accessible names; no status relies solely on color.

## Assumptions

- V1 targets desktop Chrome in normal browsing windows, with one active shared session
  per extension installation. Other browsers, mobile, and private browsing are outside v1.
- A supported page is a normal web page on which the user has granted required overlay
  access. Browser-owned or otherwise restricted pages use extension controls instead.
- The initial drawing is a 64-by-64 grid displayed as a 256-by-256-pixel drawing area,
  with eight named colors below it: black, white, red, orange, yellow, green, blue,
  and purple. Blank cells start white; painting white serves as erasing.
- The canvas size is fixed in v1. An overlay includes space for palette, status, and
  edge handles; compact mode is used only when the available viewport cannot fit it.
- Pairing requires two complete message handoffs: offer to partner, reply back to inviter.
  Users choose how to exchange codes; no verified-person or private-channel check is
  required. No account, automatic message
  delivery, short server-resolved room code, hosted rendezvous or paid fallback is provided.
- Canvas content belongs to a live session. Brief interruptions retain only the last
  confirmed drawing for up to ten minutes; explicit Leave ends it immediately. Browser
  restart may resume with intact local identity/state and another manual exchange, but
  indefinite drawing history and globally authoritative expiry are not provided.
- Pending local marks may preview before delivery, with visible pending status. They
  are not confirmed work and may be discarded during recovery with an explanation.
- Connection presence on an unsupported page can continue while the browser allows
  it. Suspension that prevents renewed confirmation follows the same lock and recovery
  rules as any other interruption.
- Both installations need a reachable direct network path and free public address discovery.
  No application server is operated. Restrictive networks may fail explicitly. Reconnection
  requiring new connection descriptions needs manual exchange; discovery does not deliver
  those descriptions. No automatic infrastructure fallback is permitted.
- Public rooms, more than two participants, drawing while alone, offline editing,
  drawing history, export, undo, canvas resizing, shared overlay placement, text or voice
  chat, and therapeutic advice are outside this feature's scope.
- Planning must document the network flow, extension execution contexts, cancellation,
  bounded retries, and failure checks required by the project constitution. This
  specification preserves user-visible behavior while the plan records the selected
  direct browser networking and framework-free rendering technologies.

- The threat model includes a malicious successfully connected participant and hostile
  host page. Such a peer can paint any valid pixels, lie about its own state, withhold
  responses or leave. The application contains its effects rather than promising honest
  cooperation or preventing an authorized participant from copying the drawing.
