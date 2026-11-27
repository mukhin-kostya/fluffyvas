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

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Connect Privately Before Drawing (Priority: P1)

As a person seeking a moment of connection, I can invite one trusted person and see
when we are both ready to use our shared canvas. Until then, drawing is unavailable.

**Why this priority**: A live connection between two people is the prerequisite for
all canvas interaction and the central product promise.

**Independent Test**: On two computers, create and accept an invitation and verify that
both extensions unlock only after both participants are ready. Repeat without a partner
and with an unauthorized third participant; neither may gain drawing access.

**Acceptance Scenarios**:

1. **Given** no active session, **When** the extension opens, **Then** it shows pairing
   controls and an explanatory locked state, with no editable canvas.
2. **Given** a fresh invitation, **When** the intended recipient accepts it, **Then**
   both participants see connecting and synchronizing states followed by Connected,
   and the same initially blank canvas becomes available.
3. **Given** an invitation has expired, been cancelled, or already been used, **When**
   another participant tries to accept it, **Then** access is denied with an explanation
   and a way to request or create a fresh invitation.
4. **Given** two participants already occupy a session, **When** a third tries to join,
   **Then** the third is denied access to its contents and the existing pair is unchanged.
5. **Given** either participant selects Leave while reachable, **When** the action
   completes, **Then** both extensions lock, the invitation cannot be reused, and the
   session ends. If the service or partner is unreachable, local access ends immediately;
   remote cleanup remains visibly pending until notification or recovery expiry.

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
restore it, interrupt the connection during a stroke, and simulate service failure.

**Acceptance Scenarios**:

1. **Given** an active session, **When** partner reachability cannot be confirmed,
   **Then** both extensions leave Connected within five seconds of losing confirmation,
   lock canvas interaction, and explain the connection problem in text.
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
6. **Given** the recovery window expires or a participant leaves, **When** either retries,
   **Then** the old session cannot resume and a new invitation is required.
7. **Given** session access has expired or been revoked, **When** a participant attempts
   to resume, **Then** access is denied, the canvas stays locked, and fresh pairing is offered.

---

### Edge Cases

- Invalid, guessed, expired, cancelled, or reused invitations; simultaneous join attempts;
  joining one's own invitation from the same installation; a third participant.
- Simultaneous writes to one pixel; repeated or reordered updates; updates belonging
  to an ended session; changes still pending when either participant leaves.
- Network loss during pairing, synchronization, or a stroke; service failure;
  revoked or expired session access; one browser closing or suspending its background work.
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

- **FR-001**: Users MUST be able to create a private invitation, share it through a
  channel of their choice, accept an invitation, cancel a pending invitation, and leave
  a session. The extension MUST NOT send invitations to other people automatically.
- **FR-002**: Invitations MUST expire after ten minutes, admit at most one other
  installation, and become unusable after acceptance, cancellation, or session end.
  Creating a replacement MUST invalidate the earlier pending invitation.
- **FR-003**: Each session MUST contain exactly two distinct participating installations
  before drawing is possible. Attempts to add a third, reuse an occupied invitation,
  or pair an installation with itself MUST be rejected without revealing canvas contents.
- **FR-004**: A fresh session MUST start with a blank shared grid. Neither participant
  may open or edit its drawing surface until both participants are authorized, mutually
  reachable, and synchronized to the same confirmed drawing.
- **FR-005**: Either participant MUST be able to leave at any time. Leaving MUST end
  local access immediately and end the shared session through revocation when reachable.
  If the service or partner is unreachable, the interface MUST identify remote cleanup
  as pending; remote drawing locks when readiness expires, and remaining remote session
  records MUST expire within the original recovery window without renewed mutual contact.
  The leaving installation MUST NOT resume or submit further changes to that session.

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
- **FR-014**: The overlay MUST follow the active supported tab in the user's focused
  normal browser window, preserving session identity and confirmed pixels. Background tabs
  and other windows MUST NOT create extra participants or accept concurrent local input.
- **FR-015**: Switching tabs, navigating, and reloading supported pages MUST NOT by
  themselves end or restart the session. Returning views MUST refresh from current shared
  state before enabling input; obsolete views MUST lose editing authority.
- **FR-016**: Unsupported pages MUST remain unmodified. Extension controls MUST explain
  why the overlay is unavailable and expose actual connection status, pairing or recovery
  actions as applicable, and Leave without revealing unrelated browsing information.
- **FR-017**: Overlay interactions MUST NOT activate underlying page controls, paint
  outside the overlay, or leave dragging or drawing active after pointer release or loss
  of focus. Page appearance and normal interaction outside the overlay MUST be preserved.

#### Connection States and Recovery

- **FR-018**: Users MUST see distinct text states for Not connected, Waiting for partner,
  Connecting, Synchronizing, Connected, Reconnecting, and Error, with an appropriate next
  action. Connected MUST require the readiness conditions in FR-004, rather than merely
  a connection attempt or an open communication channel.
- **FR-019**: Connection readiness MUST expire after at most five seconds without
  renewed confirmation that the partner is reachable. Detected loss or expired confirmation
  MUST immediately lock drawing and the palette, end any stroke, and cover the canvas
  with an explanation. Confirmation MUST also be renewed before a returning tab can edit.
- **FR-020**: Unconnected, waiting, connecting, synchronizing, recovering, and failed
  states MUST NOT accept drawing or accumulate an offline drawing queue. Controls needed
  for pairing, recovery, moving the locked overlay, and leaving MUST remain available.
- **FR-021**: A connection attempt MUST produce readiness or an actionable result within
  30 seconds. Automatic recovery MUST stop within 30 seconds of an interruption and offer
  Retry and Leave. A new explicit retry MUST NOT create parallel attempts or sessions.
- **FR-022**: A session interrupted without an explicit Leave MAY resume for up to ten
  minutes after last confirmed partner contact. During recovery it MUST retain the last
  confirmed drawing, restore both participants to the same state before unlocking, and
  visibly report any discarded unconfirmed work. Edits from an obsolete session MUST fail.
- **FR-023**: Expired or revoked session access MUST lock interaction and explain that
  fresh pairing is required; it MUST NOT endlessly retry invalid credentials or silently
  replace the session. Failure messages MUST distinguish connectivity, access, and service
  problems when known, and acknowledge uncertainty when the cause is unknown.

#### Privacy, Security, and Accessibility

- **FR-024**: Only the two authorized participants MUST be allowed to view or modify
  their session. An invitation, page script, or unrelated session MUST NOT grant access
  after its authorization has expired or been revoked.
- **FR-025**: Before pairing completes, users MUST be told that pixel changes are shared
  with their partner and what recovery retention applies. Acceptance MUST require an
  explicit action. Page content, URLs, browsing history, and unrelated personal information
  MUST NOT be collected or transmitted for pairing or canvas synchronization.
- **FR-026**: Canvas and pairing data MUST be protected in transit. Credentials MUST
  NOT appear in page-readable controls, URLs, user-facing errors, diagnostic logs, or
  telemetry. Untrusted pages MUST NOT be able to invoke privileged session actions.
- **FR-027**: Invalid, oversized, out-of-range, unauthorized, or obsolete-session input
  MUST be rejected without changing confirmed pixels or disrupting the legitimate pair.
  Data received from a partner or page MUST never be executed as code or active content.
- **FR-028**: Session canvas content and access credentials MUST be removed from
  service storage on acknowledged explicit revocation or recovery expiry. If revocation
  cannot reach the service, deletion follows the existing recovery deadline rather than
  an unverified claim of immediate remote cleanup.
  A leaving extension MUST clear its own session data immediately; its online partner
  MUST clear theirs when notified, within five seconds. An inactive or offline extension
  MUST clear ended or expired session data on its next activation, before displaying
  the canvas or permitting access. Pending invitations MUST be removed when invalidated
  or expired. Canvas content and credentials MUST NOT enter persistent logs, telemetry,
  or archival backups.
- **FR-029**: Pairing, session, palette, and recovery controls MUST have meaningful
  accessible names and keyboard access. Status and selected color MUST NOT depend on
  color alone; focus MUST remain visible. Full keyboard pixel painting is outside v1.
- **FR-030**: Browser permissions MUST be limited to documented feature needs; additional
  site access MUST be explained before being requested. Readable status and instructions
  MUST use English in v1.
- **FR-031**: Invitations MUST resist guessing, and repeated failed admission attempts
  MUST be limited without revealing session contents or disconnecting the existing pair.
  The planning phase MUST set explicit admission limits and corresponding abuse checks.

### Key Entities *(include if feature involves data)*

- **Participant**: One extension installation with session-specific access; at most one
  active or pending pairing per installation. Tabs are views, not separate participants.
- **Invitation**: A private, temporary admission credential with creator, expiration,
  and pending, accepted, cancelled, or expired state; grants admission only once.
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

- **SC-001**: At least 9 of 10 first-time user pairs can join from a valid invitation
  and exchange their first pixel within two minutes, without external instructions.
- **SC-002**: Across 100 attempts covering absent partners, invalid invitations,
  synchronization in progress, disconnection, expiry, and revoked access, zero drawing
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
  disables drawing within five seconds of the last valid partner confirmation. Every
  failed connection or recovery attempt offers a next action within 30 seconds.
- **SC-008**: Across 20 recoverable interruptions lasting less than ten minutes, both
  canvases restore identical confirmed work before drawing unlocks; no repeated action
  is applied and any discarded unconfirmed work is disclosed.
- **SC-009**: All attempts in the unauthorized-access acceptance suite are denied
  without revealing canvas contents. Inspection of transmitted data and diagnostics
  finds no page content, browsing URLs, history, or logged canvas content or credentials.
- **SC-010**: In all lifecycle checks, extension and service storage contain no session
  content or usable credentials after the deletion deadlines in FR-028. Online partners
  clear ended sessions within five seconds; inactive installations clear them before
  displaying a canvas on their next activation. Ended session access is always rejected.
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
- Pairing uses a private invitation credential manually shared outside the extension.
  Accepting it expresses consent to the named sharing and retention behavior. No accounts,
  contact discovery, messaging, or automatic invitation delivery are required in v1.
- Canvas content belongs to a live session. Brief interruptions retain only the last
  confirmed drawing for up to ten minutes; explicit Leave ends it immediately. Browser
  restart may resume an unexpired session, but indefinite drawing history is not provided.
- Pending local marks may preview before delivery, with visible pending status. They
  are not confirmed work and may be discarded during recovery with an explanation.
- Connection presence on an unsupported page can continue while the browser allows
  it. Suspension that prevents renewed confirmation follows the same lock and recovery
  rules as any other interruption.
- The two installations need an available connection service or equivalent connectivity
  facility and network access. Its selection, operation, trust boundaries, data deletion,
  message limits, and threat controls must be resolved in planning; the repository
  currently contains no application or deployed connection service.
- Public rooms, more than two participants, drawing while alone, offline editing,
  drawing history, export, undo, canvas resizing, shared overlay placement, text or voice
  chat, and therapeutic advice are outside this feature's scope.
- Planning must document the network flow, extension execution contexts, cancellation,
  bounded retries, and failure checks required by the project constitution. This
  specification chooses user-visible behavior without prescribing a transport or stack.
