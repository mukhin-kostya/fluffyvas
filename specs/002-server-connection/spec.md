# Feature Specification: Server Connection for Shared Drawing

**Feature Branch**: Not created; this specification is independent of the current `main` branch.

**Created**: 2026-11-29

**Status**: Draft — clarification complete; ready for planning

**Input**: User description, translated into English: "Create a specification for
migration to a server connection. Preserve shared drawing for two people, the canvas
following the user between tabs, and local settings. Describe inviting the second
participant, connecting, disconnecting, recovery, and server unavailability."

## Clarifications

### Session 2026-11-29

- Q: What is the invitation code format (2026-12-02)? → A: Exactly six uppercase English letters or digits, sampled cryptographically. Pasted lowercase is accepted and normalized; the server enforces expiry, uniqueness among reserved locators and a shared guessing budget. Established member tokens remain independent.
- Q: How should the second participant join the room? → A: The creator shares a single-use invitation code through a method of their choice. The first eligible other installation submitting it joins automatically, without creator approval.
- Q: How long should an unused invitation code remain valid? → A: Five minutes from creation (owner update, 2026-12-02). Reading, copying or reopening it does not extend expiry; consumption, cancellation or room termination can invalidate it earlier.
- Q: How long should the room and drawing remain recoverable after either participant loses contact? → A: Ten minutes after the last confirmed mutual contact. Fresh synchronized contact with both participants keeps an active room alive without a fixed total duration; lone activity or retries do not extend recovery retention.
- Q: Should the room and confirmed drawing survive a server restart? → A: Yes. The service saves the current room and confirmed canvas until termination or expiry, without drawing-version history. Restart recovery preserves the original retention deadline rather than resetting it.
- Q: What should happen when either participant selects Leave session? → A: End the room for both participants, revoke access and delete its canvas. Starting again requires a fresh invitation. Local clearing is independent of service availability; remote deletion is acknowledged when reachable or follows the existing expiry deadline.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Invite One Partner Through the Service (Priority: P1)

As a person seeking connection, I can create a private shared space, send one invitation
to my partner using a method I choose, and draw once we have both joined. There is no
return connection message for the inviter to import.

**Why this priority**: Two people must be able to connect without a direct network path
between their computers or manual network configuration.

**Independent Test**: Use two installations on different networks that can reach the
service but cannot communicate directly. Create/share an invitation, join, and verify
both become ready with the same blank canvas. Also test an outsider and another room.

**Acceptance Scenarios**:

1. **Given** no session, **When** FluffyVas opens, **Then** Create invitation and Join
   with invitation are available with a service-sharing explanation; drawing is locked.
2. **Given** the creator accepts the disclosure, **When** creation succeeds, **Then**
   a copyable invitation and remaining lifetime appear with Waiting for partner.
3. **Given** an unexpired invitation, **When** another installation explicitly accepts
   the disclosure and joins, **Then** one partner is admitted and both synchronize before
   Connected appears, without login, creator approval or a return-message handoff.
4. **Given** a pending invitation, **When** the popup closes and reopens, **Then** the
   identical invitation and remaining lifetime return without recreating the room.
5. **Given** invalid, expired, cancelled or used invitation material, **When** joining
   is attempted, **Then** safe rejection reveals no drawing or participant data.
6. **Given** simultaneous joiners, **When** admission completes, **Then** at most one
   becomes the partner; other installations cannot read the drawing or replace a member.
7. **Given** separate rooms, **When** participants address changes or state requests to
   a room where they have no membership, **Then** they cannot read or change that room.
8. **Given** a pending invitation, **When** its creator cancels it, **Then** local output
   clears and reachable service admission is revoked; an unreachable service follows
   the same truthful acknowledgement and expiry rules as Leave.

---

### User Story 2 - Draw Together With Accurate Confirmation (Priority: P1)

As either participant, I can draw on the same pixel canvas and distinguish pending marks
from changes that have reached our shared drawing.

**Why this priority**: The connection changes while the supportive interaction stays familiar.

**Independent Test**: Draw from both installations, including simultaneous conflicts,
then interrupt acknowledgement during a stroke and compare outcomes after recovery.

**Acceptance Scenarios**:

1. **Given** both participants are ready, **When** either selects a color and draws,
   **Then** valid crossed cells appear in that color on both canvases.
2. **Given** simultaneous edits, **When** they settle, **Then** different-pixel edits
   survive and same-pixel conflicts have the same result on both canvases.
3. **Given** delayed acknowledgement, **When** local marks are previewed, **Then** they
   remain visibly pending rather than labelled shared or confirmed.
4. **Given** a repeated edit or interrupted acknowledgement, **When** communication
   resumes, **Then** accepted work is reconciled without duplication or reversing newer work.
5. **Given** an absent partner or incomplete readiness, **When** drawing is attempted,
   **Then** no new input is accepted or queued offline.
6. **Given** pointer cancellation or focus loss, **When** a stroke ends, **Then** unsent
   marks clear with an explanation; submitted work retains its actual outcome, and an
   unrelated partner edit cannot falsely confirm discarded input.

---

### User Story 3 - Understand Interruptions and Recover (Priority: P1)

As either participant, I can distinguish an absent partner from an unavailable service,
understand why drawing is locked, and recover the same room and confirmed drawing.

**Why this priority**: A service connection must not falsely imply being together.

**Independent Test**: Disconnect either installation, make the service unavailable
before/during a session, restore it within retention, and restart it with retained room
state. Repeat with expired access and unrecoverable room data.

**Acceptance Scenarios**:

1. **Given** a reachable service but no ready partner, **When** the canvas opens,
   **Then** Waiting for partner or Reconnecting appears and drawing remains locked.
2. **Given** a ready session, **When** known loss occurs or readiness expires, **Then**
   drawing locks, the active stroke ends and text explains the next action.
3. **Given** an interruption with valid access, **When** service and partner return and
   complete recovery within ten minutes of last confirmed mutual contact,
   **Then** bounded automatic recovery restores the same members and confirmed drawing
   before editing, without a new invitation.
4. **Given** an unavailable service during create, join or recovery, **When** the attempt
   ends, **Then** an actionable service error appears within 30 seconds; Retry and local
   Leave remain available without endless loading or parallel retry loops.
5. **Given** an ordinary service restart within retention, **When** both reconnect,
   **Then** saved current membership and confirmed pixels return without duplicate changes
   or silent replacement by a blank canvas; the existing retention deadline is unchanged.
6. **Given** expired access, invalid membership or unrecoverable room state, **When**
   recovery is attempted, **Then** it stays locked and explicitly offers fresh invitation;
   no new room or different partner is substituted automatically.
7. **Given** a protocol violation, **When** detected, **Then** the offending connection
   closes and affected editing locks with Retry/Leave; recovery needs explicit Retry.
   A rejected outsider cannot disconnect an otherwise healthy pair.

---

### User Story 4 - Leave and Expire Predictably (Priority: P1)

As either participant, I can end our session and understand what was removed locally,
what deletion the service acknowledged, and what must expire while unreachable.

**Why this priority**: A server must not introduce indefinite retention or false deletion claims.

**Independent Test**: Leave from either member online/offline, inspect synthetic
session records, retry interrupted deletion, and observe invitation/recovery expiry.

**Acceptance Scenarios**:

1. **Given** a live room, **When** either member leaves, **Then** local session material
   clears; the reachable service permanently ends the room for both, revokes access,
   deletes its drawing and notifies the partner to clear it.
2. **Given** an unreachable service, **When** a member leaves, **Then** local Leave
   completes independently and prevents local resume; no unacknowledged remote deletion
   is claimed, and remote records expire by their existing deadline.
3. **Given** a pending invitation or interrupted room, **When** its lifetime expires,
   **Then** it cannot admit or restore anyone and managed content/access material is purged.
4. **Given** a deletion failure, **When** the result is shown, **Then** interaction
   stays locked, the incomplete scope is identified and retry does not revive the session.
5. **Given** copied invitations, **When** the room ends, **Then** they cannot reopen it;
   the UI explains that external conversation/clipboard copies cannot be erased.
6. **Given** a member has explicitly left, **When** they reopen FluffyVas or choose Retry,
   **Then** the old room cannot resume during the recovery window; starting again needs
   a fresh invitation and a new blank room.

---

### User Story 5 - Preserve Browsing and Local Settings (Priority: P2)

As a participant, I can keep browsing with the same canvas, move it by its edges, and
retain my own position and color without affecting my partner.

**Why this priority**: The migration must preserve the established daily interaction.

**Independent Test**: While the partner draws, switch/reload tabs, visit a restricted
page, revoke site access, drag each edge, scroll and resize the viewport.

**Acceptance Scenarios**:

1. **Given** a live room, **When** supported tabs switch/reload, **Then** one active
   overlay returns with current pixels and local preferences, without new admission;
   obsolete views cannot edit.
2. **Given** a visible overlay, **When** an edge is dragged or the page scrolls,
   **Then** movement does not paint/resize the canvas and scrolling leaves its viewport
   position fixed; controls stay reachable after zoom/resize, and ordinary interaction
   with unrelated page content remains unchanged.
3. **Given** local position/color changes, **When** the partner observes their view,
   **Then** their preferences are unchanged; remote input cannot change local settings.
4. **Given** unsupported/ungranted pages or revoked access, **When** visited, **Then**
   those pages stay unmodified and lose their overlay, while the room continues; the
   popup reports permission and connection states separately.
5. **Given** return to a supported authorized page or an explicit new grant, **When**
   the overlay returns, **Then** current pixels and fresh readiness precede editing,
   without automatic repeat prompts or another invitation.

### Edge Cases

- A creator joins their own invitation from another tab; tabs cannot occupy both slots.
- Joiners race, or the selected installation repeats its join; no third member is created.
- Creation succeeds but its result is lost; Retry must not silently create parallel rooms.
- The popup closes during create/join; reopening reconciles without resubmitting that action.
- The service accepts a mark before partner delivery is acknowledged, then contact is lost.
- A stale connection or previously active tab submits work after its authority is replaced.
- Service restart, lost room records, exhausted capacity or an outage beyond recovery expiry.
- Corrupt/expired local access or a clock discontinuity makes recovery unsafe.
- Leave races with creation/recovery; delayed results cannot resurrect the session.
- Malformed/extra fields, wrong-room data, forged status, floods or privileged commands arrive.
- Permission is revoked during a stroke, focus is lost or the viewport cannot fit the overlay.
- An inactive installation or service resumes after its deletion deadline.

## Requirements *(mandatory)*

### Functional Requirements

#### Migration and Admission

- **FR-001**: The installations MUST communicate through the application service without
  requiring a direct path between them. New admission MUST NOT need the old offer/reply
  handoff or a return message from the partner.
- **FR-002**: An installation MUST have at most one pending/active room. A room MUST have
  one creator and at most one partner; tabs/windows are views, not members. Unadmitted
  installations and other rooms MUST have no access to its drawing or member data.
- **FR-003**: Creation/join MUST require explicit action after disclosure. The creator
  receives an cryptographically sampled six-character A–Z/0–9 private invitation valid for five minutes from creation,
  unless consumed, cancelled or invalidated by room termination earlier;
  reading/copying/reopening it MUST NOT renew expiry. The creator MUST be able to cancel
  a pending invitation, clearing output and ending its pending room under FR-024.
- **FR-004**: Admission MUST select the first eligible joining installation exclusively
  without a separate creator-approval step, and consume further admission through that
  single-use invitation code. Self-join, third members,
  outsider replacement and expired/cancelled/ended invitations MUST be rejected. Legitimate
  resume uses retained member access, not reopening a consumed invitation.
- **FR-005**: Repeated actions MUST NOT create extra rooms/members or repeat effects.
  Unknown outcomes MUST be reconciled before a new explicit intent. Reopened popups MUST
  restore valid invitation/joining state and remaining lifetime without recreating rooms,
  resetting limits or reading the clipboard. Completed, failed, cancelled, expired or
  left exchanges MUST clear managed invitation output.

#### Shared Canvas and Confirmation

- **FR-006**: Preserve the 64-by-64 white-initialized grid and bottom palette of white,
  black, red, orange, yellow, green, blue and purple, with a 256-by-256-pixel drawing area.
  White erases. Drawing MUST affect
  valid crossed cells only, including the final in-bounds segment on exit; held re-entry
  MUST NOT restart a terminated gesture.
- **FR-007**: Both ready members MUST be able to draw. Accepted different-pixel edits
  MUST survive and same-pixel edits MUST converge under one consistent room order.
  Delayed/repeated/recovered delivery MUST NOT duplicate effects or reverse newer accepted work.
- **FR-008**: Pending previews MUST differ from confirmed work. Shared/confirmed delivery
  MUST require service acceptance and partner acknowledgement of application; service
  acceptance alone MUST NOT be called partner delivery. Interrupted outcomes MUST be
  reconciled before retry/discard. Confirmed work MUST NOT be silently lost, and discarded
  unsent work MUST be disclosed.
- **FR-009**: Drawing and palette changes MUST remain locked without two-member readiness;
  no solo/offline input queue is permitted. Focus loss, cancellation and revoked view
  authority MUST stop gestures without falsely confirming discarded input. Local movement,
  recovery and Leave controls MUST remain available while drawing is locked.

#### Status, Recovery and Server Failure

- **FR-010**: Text states MUST distinguish Not connected, Creating invitation, Waiting
  for partner, Joining, Synchronizing, Connected, Reconnecting and Error. Known invitation,
  permission, presence, service and synchronization failures MUST have distinct explanations
  and next actions; unknown causes MUST remain explicitly unknown.
- **FR-011**: Connected MUST require valid membership, reachable service, fresh evidence
  of the selected partner's presence and matching confirmed drawing. Evidence expires
  within five seconds of the observation establishing it; late delivery cannot refresh
  old evidence. Known loss locks immediately; expired readiness locks before any edit,
  including activation after suspension.
- **FR-012**: Each automatic creation/admission/synchronization/recovery attempt MUST
  produce a result or actionable failure within 30 seconds. Human invitation waiting has
  its own expiry. Retry frequency and work MUST be bounded, with one active recovery
  per installation and explicit stop conditions. A failed automatic attempt requires
  explicit Retry; retries/polling MUST NOT extend invitation/recovery lifetimes.
- **FR-013**: Valid retained access/state MAY recover automatically without a new
  invitation. Restore the same room, members and confirmed drawing, reconcile uncertain
  edits and renew readiness before unlocking. The service MUST save current room membership,
  confirmed canvas and retention deadline so they survive ordinary service restart within
  retention, without storing drawing-version history. A restart MUST NOT reset the deadline;
  missing/corrupt records or invalid
  membership MUST yield a locked explicit failure, never a silently blank replacement.
- **FR-014**: A room interrupted without Leave MUST remain recoverable until ten minutes
  after last confirmed mutual contact, unless its access/state is unsafe or unrecoverable
  under FR-013. Content/access MUST NOT remain usable beyond that deadline. Only fresh
  synchronized contact with both members may renew this deadline; a lone member,
  service availability, duplicates, Retry or invitation
  reads MUST NOT renew it. Expired/ended access MUST NOT resume.
- **FR-015**: Unavailable or full service MUST produce safe actionable failure, no false
  Connected and no loss of unrelated active rooms. Local Leave MUST remain available.
  Destructive room-state loss MUST require explicit fresh admission instead of substituting
  another room, partner or blank drawing.

#### Browsing and Local Preferences

- **FR-016**: Preserve one active overlay on the selected supported tab in the focused
  normal window. Tab switching/navigation/reload MUST NOT itself end/recreate rooms or
  add members. Returning views MUST obtain current pixels and readiness before input;
  obsolete views MUST lose editing authority.
- **FR-017**: Preserve four edge handles, fixed viewport placement on scroll, reachable
  controls after drag/zoom/resize and compact presentation when necessary. Movement and
  palette/session controls MUST NOT paint or activate underlying page controls.
- **FR-018**: Position/color MUST remain local preferences shared across one installation's
  tabs and retained independently of rooms and Leave until local reset or extension removal.
  The shell may change position only;
  bound local controls may change position/color. Neither partner nor service messages
  may change those preferences or permission grants.
- **FR-019**: Unsupported/ungranted pages MUST remain unmodified. Denial/revocation MUST
  remove their overlay/authority without ending the room or deleting its drawing. Grants
  require explicit user action; repeat background prompts are prohibited. Popup permission,
  room status, invitation, recovery and Leave controls MUST work without an available overlay.

#### Privacy, Containment and Lifecycle

- **FR-020**: Document service processing of room messages/drawings in the README,
  visibility of connection addresses/content, retention, external copies and bearer access:
  whoever obtains an unused invitation may join. Do not claim verified human identity,
  anonymity or content hidden from the service. Users choose the sharing method.
  As requested on 2026-12-03, the popup omits the connection introduction, disclosure
  accordion and acknowledgement checkbox. Creating/joining requires its explicit button
  action, without a separate checkbox. The popup also omits the site heading, origin,
  status and explanatory paragraph; the native site-permission action remains available.
- **FR-021**: Application traffic MUST be encrypted in transit with normal endpoint
  identity checks, and destinations MUST be documented/constrained rather than chosen
  by remote input. Room access or service messages MUST NOT grant control of unrelated
  page content, navigation, clipboard, browser APIs, permissions, preferences or storage.
  Page integration MUST be limited to mounting, positioning/removing the overlay and its
  own controls; it MUST NOT read or modify unrelated page content.
- **FR-022**: Every incoming participant/service/internal message MUST match finite,
  documented types, exact fields, membership, room, current connection, pixel bounds and
  applicable phase before effects. Unknown/extra fields and unauthorized commands MUST
  be rejected. A page or unrelated frame cannot gain authority by imitating extension traffic.
- **FR-023**: Client/service sizes, rates, queued work, admission attempts and retained
  state MUST be bounded. Every message MUST carry a number scoped to its documented
  sender/connection; repeats MUST NOT repeat effects or renew lifetimes. Drawing identity
  MUST survive recovery independently of message numbers. Incoming protocol/limit
  violations close the offending connection and lock affected editing with explicit Retry;
  valid duplicates are harmless. Malicious traffic MUST NOT affect other rooms or create
  unbounded work. Bounded outgoing congestion MUST NOT be misreported as malicious input.
- **FR-024**: Leave by either member MUST request permanent termination for both members;
  upon service acknowledgement it MUST end the room, revoke both members' access and
  invitations, and clear drawing/pending work/access material. An installation that left
  MUST NOT resume that room during the recovery window; starting again requires a fresh
  invitation and new room. Local clearing
  MUST complete or show a locked deletion error within five seconds; reachable service
  and notified partner MUST clear within five seconds of receipt. Unreachable components
  follow the existing FR-014 deadline or purge before serving/rendering on next activation.
  Remote deletion MUST NOT be claimed without acknowledgement; old codes/results cannot
  revive ended local access.
- **FR-025**: Unjoined invitation/room data and access MUST expire five minutes from
  creation, or earlier on cancellation/room termination, and clear within five seconds
  of expiry, or before serving/rendering
  after inactivity. Interrupted-room data follows FR-014/024. Only bounded non-secret
  replay/admission metadata may survive clearing for at most ten minutes; it contains
  no pixels, reusable credentials or connection material. Local preferences are the
  documented non-content exception.
- **FR-026**: Drawings, invitations, credentials, personal page data and browsing history
  MUST NOT enter diagnostics, telemetry or app-managed backups, including at the service.
  Diagnostics use fixed non-identifying codes/states. External conversation/clipboard
  copies and copies an authorized participant makes are outside deletion guarantees.
- **FR-027**: Non-drawing controls MUST have accessible names, keyboard access and visible
  focus. Status, pending work and selected color MUST NOT rely on color alone. Product
  controls and instructions remain in English.
- **FR-028**: Upgrades MUST preserve local color/placement. Legacy connection descriptions
  and sessions MUST NOT become service invitations or be uploaded/resumed silently.
  Explain fresh admission, clear obsolete session material before new participation and
  expose any clearing failure. Old/unsubmitted drawings MUST NOT enter a new room.

- **FR-029**: The extension popup MUST place a keyboard-operable switch named Canvas
  enabled beside its name/subtitle, with a separator below the header. No visible Canvas
  label, On/Off text or normal helper paragraph is shown. It controls installation-local
  visibility independently of membership. Showing the canvas additionally requires an
  admitted two-person room; enabling the switch, granting site access, reload/focus and
  browser restart MUST NOT mount a canvas without that room. Ending the session removes
  the shell and revokes its leases. A retained room may show locked recovery controls.
  Off MUST remove the current canvas shell and remain Off across focus changes, tabs,
  page reloads, worker/browser restarts and room termination. It MUST NOT erase drawings,
  change position/color, disconnect the partner or affect the partner's visibility.
  On MUST show only the currently permitted document using the existing readiness and
  lease rules. Missing preference data preserves the existing enabled default; unusable
  display settings MUST fail hidden without blocking recovery or popup Leave.
- **FR-030**: The canvas shell MUST have square corners and one visually continuous
  draggable frame, including its corners, while preserving keyboard placement. Branding
  and Leave MUST be absent from the canvas. Leave remains available only in the extension
  popup; compact canvas layout provides access to those extension controls.

### Key Entities *(include if feature involves data)*

- **Participant**: One extension installation with room-scoped access as creator or partner;
  tabs are views, and membership does not establish a real-world person's identity.
- **Invitation**: Private expiring admission to a pending room, with creator, creation
  time, fixed expiry five minutes after creation, remaining lifetime and
  consumed/cancelled/expired state; admits one partner only.
- **Shared Room**: Two fixed membership slots, admission state, confirmed drawing,
  presence/readiness and recovery deadline ten minutes after last confirmed mutual
  contact; continued synchronized contact keeps it active without a fixed total duration.
  It ends when either member leaves.
- **Member Access**: Authority to resume as the same member until revocation/expiry,
  conferring no additional member slot, page access or browser control.
- **Shared Canvas and Change**: The grid, consistently ordered accepted changes and
  pending versus partner-confirmed outcomes sufficient to reconcile interrupted delivery.
- **Local Overlay Preferences**: Position/color retained across tabs, rooms and upgrade,
  independent of the service and other participant.

## Success Criteria *(mandatory)*

### Measurable Outcomes

Normal timing assumes both installations can reach the service, no induced loss, at most
100 ms round-trip delay from each to the service, and up to 100 changed pixels/second
per participant. Human waiting/outages are separate. Convergence assumes conforming
members; hostile-member containment does not.

- **SC-001**: At least 9 of 10 first-time pairs create/share one invitation, join and
  exchange a first pixel within two minutes using only in-extension guidance. Controlled
  acceptance includes two physical networks with no usable direct path.
- **SC-002**: Across 100 attempts covering solo rooms, absent partners, joining, delayed
  synchronization, server loss, expiry and ended access, zero drawing actions are accepted
  without readiness. Known loss locks immediately; otherwise loss locks within five
  seconds and before the next edit after suspension.
- **SC-003**: At least 95% of accepted changes reach the partner within 500 ms and all
  within two seconds under the normal timing/workload envelope.
- **SC-004**: In 100 simultaneous-drawing trials including same-cell conflicts, both
  canvases match within two seconds after input stops, with zero duplicate effects or
  reversals of newer accepted work across repeated delivery and recovery.
- **SC-005**: Across 30 tab switches/reloads and 20 scroll trials, current views become
  usable within one second after page availability and renewed readiness; no extra member
  is created, scroll drift is at most one displayed pixel, and movement/color selection/
  resize causes zero unintended painted cells.
- **SC-006**: Across 20 recoverable interruptions including service restarts, with recovery
  completed within ten minutes of last confirmed mutual contact, the same
  members and confirmed drawing return before editing, with no new invitation or lost
  confirmed work. Each automatic attempt ends within 30 seconds; expired/missing state
  remains locked, and discarded unsent work is explained.
- **SC-007**: In every malformed/unauthorized/flood/cross-room case, zero effects reach
  unrelated pages, rooms, preferences, permissions, clipboard or browser actions. Across
  20 concurrent-join races, each invitation admits at most one partner.
- **SC-008**: Every Leave/expiry/storage-failure check meets FR-024/025 deletion deadlines;
  either member's acknowledged Leave ends access for both, and no Retry, old invitation
  or delayed result restores it. Diagnostics/app-managed backups
  contain zero test drawing content or reusable access material.
- **SC-009**: At least 9 of 10 usability participants distinguish Waiting for partner,
  Connected, Reconnecting and Service unavailable and identify the next action unaided.
  All non-drawing controls are identifiable/operable by keyboard without color cues.
- **SC-010**: In ten upgrade trials, all retain local color/placement, disclose fresh
  admission and upload zero legacy drawing/access material. Reopened pending invitations
  remain identical and never extend their original expiry.

## Assumptions

- [Constitution v4.0.0](../../.specify/memory/constitution.md) governs. This feature replaces
  the connection/admission/recovery assumptions of [001-shared-pixel-canvas](../001-shared-pixel-canvas/spec.md)
  for the migrated product. Its direct-only/server-prohibition rules remain historical,
  not additional requirements for this migration; other preserved behavior is stated above.
- Desktop Chrome in normal windows, supported authorized pages, the fixed drawing area,
  palette, movement and compact view remain the baseline. Mobile, private browsing and
  other browsers are outside this feature.
- Admission uses one private copy/paste invitation code, consumed by the first eligible
  other installation. No public directory, account, contact lookup, creator approval round
  trip or verified-person claim is required. Copy is explicit; no access material is placed
  in page-readable controls or URLs.
- Invitations expire five minutes after creation; interrupted rooms expire ten minutes
  after last confirmed mutual contact. Five-second readiness and 30-second automatic
  work bounds remain. Fresh synchronized two-member contact can maintain an active room
  without a fixed total duration; activity by a lone member or retries cannot.
- The service is trusted to process content and enforce room membership. Service messages
  remain untrusted at clients and cannot escape the canvas/session boundary. Hiding
  content from the service is outside this feature and must not be claimed.
- The service saves current room state and confirmed canvas for restart recovery only
  until termination/expiry, preserving the existing deadline. Drawing-version history,
  indefinite archives, undo, export, chat, solo/offline drawing and more than two members
  are excluded.
- Explicit Leave by either member ends the shared room for both and deletes its canvas
  under FR-024. Recovery retention applies to interruptions without Leave. A new session
  after Leave requires a fresh invitation and starts with a blank drawing.
- Deployment targets no recurring infrastructure charges within suitable free usage
  allowances. Provider, enforceable limits, deployment credentials and capacity are
  planning dependencies; this specification authorizes no paid resources.
- Server stack, hosting, wire formats, synchronization algorithms and deployment belong
  to the plan/contracts. Earlier direct-connection tests do not establish acceptance of
  the migrated system; new behavior needs fresh evidence.
