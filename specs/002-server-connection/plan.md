# Implementation Plan: Server Connection for Shared Drawing

**Feature context**: `002-server-connection`; Git branch: `main` (no branch hook configured).
**Date**: 2026-11-29. **Spec**: [spec.md](spec.md).
**Status**: Shared-host deployment at fluffyvas.site and AI review completed at `3673bfa`;145 Linux cases and package audits passed, plus a separate actual-origin public probe. Provider-side, physical-network and participant observations remain open. Actual outcomes: [deployment evidence](../../docs/evidence/deployment-fluffyvas-site.md).

## Summary

Replace WebRTC/manual offer-reply with a self-hosted WSS service that authoritatively
orders one canvas for two fixed members. The owner selected an existing self-managed
host rather than provider-managed recovery history. Preserve strict TypeScript/native
Canvas, browsing continuity, local preferences, isolation and truthful confirmation.

Use Node HTTPS + ws + native SQLite in one process; retain current transaction state
and bounded receipts, not an event archive. The MV3 worker owns the single member data
socket independently of tabs/popups. A private single-use invitation admits the first
eligible partner. Only fresh synchronized two-member contact unlocks drawing and renews
the accepted ten-minute recovery deadline. Leave ends the room for both.

## Technical Context

**Language/Version**: TypeScript6.0.3, Node26.13.1, Chrome133+; no React. Server/common
code is separately typechecked from extension DOM/Chrome code.

**Primary Dependencies**: Existing esbuild0.28.2 / Playwright1.65.1 retained. Server-only
ws8.23.1 and @types/ws8.18.2. Native node:https/crypto/sqlite, using the typed compatibility
import DatabaseSync as Database with existing @types/node26.6.11. Node SQLite is a
release-candidate API: pin runtime, verify actual persistence/crash behavior. No ORM,
cloud SDK, Redis, container requirement or second authority.

**Storage**: Versioned local IndexedDB2 room journal; trusted chrome.storage.local
preferences unchanged. One server SQLite file, ordinary tables, atomic current room
record plus bounded prepare/end metadata. DELETE journal, EXTRA synchronization,
secure_delete=ON, no backup/PITR/archive. Full definitions: [data-model.md](data-model.md).

**Testing**: node:test pure/schema/reducer/real SQLite, service subprocess/TLS sockets,
Playwright native runtime/UI/upgrade/browser-restart, isolated timing and actual elapsed
expiry/physical-network observations. Synthetic content and aggregate reports only.

**Target Platform**: Existing operator-controlled Linux host (Ubuntu24.04 baseline),
maintained clock, local disk, public TLS endpoint; unprivileged systemd Node service and
operator-managed Certbot renewal. Hardware/DNS/ports/certificates are deployment inputs,
not resources bought or configured by this command. Details: [deployment](contracts/deployment.md).

**Project Type**: Browser extension + shared protocol module + separately built room service.

**Performance Goals**: Spec SC001–010; p95 partner visibility500ms/all2s at100 changed
cells/s per member and <=100ms RTT/member-to-service; fresh readiness<=5s; attempts<=30s.
These are design targets, not old WebRTC results or measurements made by planning.

**Constraints**: Two fixed members, one room per ordinary installation, no solo/offline
queue, no remote page/browser/preference commands. Single-use10min invitation,10min
mutual-contact recovery, no session history, exact finite messages, bounded resources.
No paid provisioning or implicit fallback. Endpoint cannot come from an invitation/peer.

**Scale/Scope**: Default8 room/reservation slots,32 ordinary +8 control sockets,16MiB
SQLite page cap and512MiB process cap. Safety bounds are not an8-room throughput claim.
Measure the normal workload on the actual existing host before claiming capacity.

## Constitution Check

*Pre-research and post-design gates use constitution4.0.0. PASS evaluates the design,
not an implemented/released service or physical-erasure guarantee.*

| Principle | Pre-research | Post-design evidence / result |
| --- | --- | --- |
| I. Reviewable networking | PASS: separate validation/transport/authority | PASS: finite single WSS route, serial reducer, explicit transactions, bounded retry/control path |
| II. Truthful status | PASS: two-member readiness | PASS: service acceptance != partner delivery; correlated5s paired proof, immutable confirmed prefix, locked recovery |
| III. Contain Every Connected Peer | PASS: preserve canvas boundary | PASS: independent member tokens, strict room/epoch/schema validation, separate local registry and existing native sender/view leases |
| IV. Privacy | Research required for hosting retention | PASS: owner chose self-host B; no provider history/backups, fixed expiry/deletion/ack scopes, precise media-remanence limitation |
| V. Failure verification | PASS: new failure evidence required | PASS: replay/crash/expiry/adversarial/upgrade/TLS/control matrix; release observations remain pending until actually performed |
| English/review workflow | PASS | PASS: English artifacts; AI review permitted with recorded scope/evidence; no fabricated implementation checks |

No constitutional exception or unresolved product/architecture clarification remains.
Actual host backup/TLS configuration, credentials and published origin must be supplied
and verified before deployment; absent inputs do not authorize paid resources or reduced
security. All technical research decisions and alternatives are in [research.md](research.md).

## Project Structure

### Documentation (this feature)

```text
specs/002-server-connection/
  spec.md
  plan.md
  research.md
  data-model.md
  contracts/
    service-protocol.md
    extension-runtime.md
    deployment.md
    migration-validation.md
  quickstart.md
  checklists/requirements.md
```

`tasks.md` is deliberately not generated here; it belongs to speckit-tasks.

### Source Code (repository root)

Planned layout, not implementation created by this command:

```text
shared/
  primitives.ts service-schemas.ts canonical.ts grid.ts
server/
  package.json tsconfig.json
  bin/start.sh
  src/main.ts config.ts tls.ts grants.ts socket.ts admission.ts room.ts store.ts expiry.ts limits.ts
  deploy/fluffyvas.service cert-renew-hook.sh
src/
  background/room-coordinator.ts wss-client.ts room-journal.ts
  background/ (existing main/router/view/site/preferences modules adapted)
  identity/migration.ts room-record.ts
  protocol/ (local runtime validation/clock/window/types retained and adapted)
  content/ overlay/ popup/ (existing UI layers preserved/adapted)
tests/
  server/ unit/ integration/ contract/ e2e/ release/ fixtures/
```

**Structure Decision**: A private root npm workspace adds server/. Shared modules are
side-effect-free and platform-neutral; server types cannot contaminate Chrome/DOM builds.
The extension never imports server filesystem/network capabilities or ships service code.
Owner-approved identity update (2026-12-02, before real installation): pin one public manifest key for the same unpacked ID across computers. Preserve that key on future upgrades. An earlier unkeyed package has a different identity; no automatic state migration between those Chrome IDs is claimed. Internal installation IDs remain distinct.

## Phase 0 — Resolved Research

- Placement: self-managed existing host, selected by owner; no Cloudflare storage/history.
- Stack: direct Node TLS + ws + SQLite, eliminating a plaintext proxy hop and extra logs.
- Ownership: MV3 worker rather than a WEB_RTC offscreen page.
- Authority: one service revision stream; <=2 accepted/unconfirmed operations and bounded
  receipts; both applied acknowledgements define shared delivery.
- Identity: private invitation plus independent member capabilities; no accounts or
  real-world-person claim. A public installation ID is not authentication.
- Creation: cached prepare -> persist a signed 30-second current-generation grant -> commit on a
  new socket. Signed fresh process generations and a process-wide latched clock guard
  prevent resurrection after metadata GC/restart/rollback; unknown outcomes reconcile.
  A previous-generation prepare cache entry cannot be re-signed or renew its deadline.
- Proof: paired issuance-bound5s rounds at2s cadence, with stable confirmed-prefix binding.
- Lifecycle: exact10min invite/recovery, separate30s initial synchronization, no restart
  renewal, terminal Leave and offline deletion limits. User input/model constraints remain intact.

## Phase 1 — Design and Contracts

### Admission and data flow

1. Trusted popup consents; worker reserves one durable intent, member token and invitation
   secret. A preparation-only WSS socket requests a cached signed creation grant, then closes.
2. Persist grant/locator before a new authenticated commit socket. Creation becomes Waiting;
   the creator copies FV2 invitation through an explicit local action. Popup reopening only reads it.
3. Guest saves its own candidate member authority before submitting the single invitation.
   Service atomically selects the first eligible partner and consumes admission. No reply handoff.
4. Both validate/apply current state, acknowledge it and answer a fresh paired round. Only
   then show Connected. The server seeing two sockets is insufficient.
5. Overlay input crosses the exact local native-Port route. Worker reserves one durable
   operation identity; service orders/commits cells and receipts before acceptance/broadcast.
   Both application acknowledgements advance shared confirmation; unsent previews stay separate.
6. On interruption/restart, use saved access and increasing socket attempts, full state,
   receipts and a new proof. No old connection or page can write through a replaced epoch.
7. Leave first fences local input/intent, purges local authority and uses one bounded reserved
   control socket. Service termination and pending owner cancellation use the same reducer.
   Offline cleanup expires remotely; no unacknowledged global-deletion claim.

### Boundary and resource decisions

[Exact service schemas](contracts/service-protocol.md) define all opening and bound
messages, primitives, number scopes, operation hashes and error handling. [Local runtime
schemas](contracts/extension-runtime.md) define the disjoint popup/shell/overlay authority,
private invitation restoration and terminal cache fencing. Neither path is a generic dispatcher.

The server serializes bounded work per room and rechecks authority/expiry inside synchronous
SQLite transactions. Stop-and-wait until shared confirmation allows continued bounded local
preview without a history log. A proven confirmed prefix remains valid while new revisions
arrive, avoiding false locking under continuous drawing. Hostile participant/service/page
input can affect valid canvas/session state only; no remote HTML, URLs, preferences or APIs.

[Deployment limits](contracts/deployment.md) govern global sockets, source buckets,
room reservations, metadata/end capacity and disk/memory caps. Reserve terminal slots at
admission, so full ordinary queues cannot prevent deletion. A fixed finite error replaces
unbounded processing, background retry or silent room eviction.

### Storage and lifecycle

Before create/join, explain that the service sees connection addresses and canvas/session
content at TLS termination, how long it retains them, and that anyone with the unused
invitation can join. WSS provides transport encryption, not participant-to-participant
end-to-end secrecy or verified human identity. External clipboard/conversation copies
and a participant's own copies are outside application deletion guarantees.

Persist only current grids/receipts/member hashes and bounded admission/end records.
No drawing-version API, cloud PITR, logging/backups or secret persistence in the page.
The approved host excludes snapshots and content-bearing dumps. Healthy cleanup is1s
sweep/<=5s deletion; an unavailable/unsafe process purges before serving again and never
renews a deadline on restart. The data model distinguishes active records from non-secret
short replay metadata and long-lived local preferences/configuration.

Local source/storage migration uses IndexedDB version2 as an old-writer fence. Delete
legacy session/certificate keys without hydrating/uploading them, preserve preferences
and unrelated state, and mark completion only after successful purge. Full native upgrade
with active old contexts must prove teardown; no offscreen API call is assumed after
removing that permission.

Creation grants include a signed process generation generated from fresh cryptographic
randomness before each service start. This volatile GrantEpoch exists independently of
room rows and is never restored, even with unchanged signing keys and an empty database.
Missing-room commit/pre-commit end requires the current generation; stale prepare cache
entries fail without replacement or re-signing. Uncommitted old reservations are released;
live rooms keep their independent tokens, state, reservations and original expiry.
First creation atomically marks its bounded prepare record committed; later loss of the
room row or prepare record cannot authorize a blank replacement through the old grant.
Within one process, a wall-clock high-water mark remains active after every room is
deleted; detected rollback latches CLOCK_UNSAFE until restart with a maintained clock
and new epoch. No generation change unlocks drawing or silently recreates pending creation.

### Removal and validation sequence

1. Implement shared contracts and service admission/store/reducer/socket behavior with
   real transactional/TLS/fault tests before binding UI to it.
2. Introduce worker-owned room journal and runtime2, guarded legacy purge, preserved local
   view authority and explicit invitation UI/status/confirmation.
3. Rebind existing Canvas/movement/site/accessibility tests and add new server/upgrade
   evidence. Keep recent cancellation, boundary clipping and stale-error fixes.
4. Delete old RTC/manual-code/certificate/P2P transaction modules, offscreen bridge/assets/
   permission, test substitutions and audit assumptions. No production dual-mode fallback.
5. Enforce exact WSS CSP/endpoint and unchanged overlay-only resource exposure; audit server
   and extension independently. Run functional checks before isolated timing.
6. Record actual host configuration, elapsed expiry, physical-network and usability
   observations. Review changed security paths with evidence; no old test pass is relabelled.

File-level mapping, every major failure class and FR/SC coverage are in
[migration-validation.md](contracts/migration-validation.md). Planned runnable validation,
configuration prerequisites and expected outcomes are in [quickstart.md](quickstart.md).
No task IDs, application code, dependencies or deployment are generated in Phase1.

### Design verification

Reviewed the eight design artifacts against constitution 4.0.0, all 28 functional
requirements, all 10 success criteria and the five accepted product clarifications.
Checked 25 relative document links, closed schema bounds, invitation/recovery deadlines,
replay/Leave races and the legacy migration boundary. Synthetic high-size service and
local envelopes serialize to 11787 and 9223 bytes respectively, within 16 KiB and the planned
depth/key/array/value limits. These are document/size checks, not runtime test results.
The implementation and release matrix remains required; no server was deployed here.

Follow-up analysis U1 is addressed in the design by the signed process generation and
process-wide clock guard. T006/T016 cover empty-store restart with the same signing key,
rolled-back wall time and an old grant; T013/T018 implement the fence. The replay case
also covers stale prepare caching, unchanged committed-member recovery and pre-commit
termination. I1's four malformed Markdown table rows are corrected without changing
their nullable types. These are design corrections, not completed runtime checks.

## Complexity Tracking

No constitutional deviations. The separate service and current accepted/confirmed grids
are required by server authority and truthful partner confirmation, not a general history
system. Short creation grants with signed process generations and a global clock guard
close the replay/resurrection gap that deleted rows and bounded tombstones alone cannot
close, without an indefinite replay archive. Removing offscreen/P2P authority reduces the
number of persistent contexts and network failure paths rather than layering two protocols.

## Authorized deployment adaptation — 2026-12-02

The owner supplied an Ubuntu VDS and `fluffyvas.site`, then requested HTTPS migration of
an existing nginx-served interview-preparation site and backend deployment on the same
443 endpoint. Preserve those files and their security headers. Use nginx for public TLS
and exact WebSocket path routing, then another verified TLS hop to Node bound only to
127.0.0.1 through optional LOCAL_TLS_PORT. This replaces the original no-proxy placement
choice only for the shared host; no plaintext transport, generic HTTP application API,
new extension authority or provider recovery history is introduced. ACME uses webroot
instead of stopping the site for standalone challenges. Renewal verifies both Node and
nginx contexts; existing direct-TLS launches remain supported.


## Six-character invitations — owner update, 2026-12-02

Use `shared/invitation.ts` for cryptographic rejection sampling, strict normalized input,
a domain-separated code hash and its deterministic16-byte room locator. Keep the existing
closed create/commit/join flow and independent32-byte member tokens, avoiding an extra
lookup round trip. Reserve code-derived locators atomically against retained rooms,
prepares and ends; collision rejection releases the local uncommitted intent so Create
can sample again. New invitations and local pending intents last300000ms. Established
room recovery and non-content replay metadata retain their separate ten-minute limits.
Read old stored invitation timestamps for established-room compatibility while clamping
waiting expiry to createdAt+300000. Old long pending codes are cleared locally.

Enforce one server-wide create.prepare/initial-join budget:16 burst, one token/second across sockets and
sources, in addition to existing per-source opens and local invalid-input controls.
Duplicates replay cached responses; rejected budget checks do not affect room state.
Resume/drawing/Leave keep independent budgets. Verify exact expiry, unchanged deadlines
on reopen/resume, collision rejection, canonical code syntax, unbiased sampling, exhausted
budget across peers, reserved Leave, full pairing/drawing/recovery, and the actual public
endpoint after deployment. Update both clients together; old FV2 display codes are invalid.


## Site permission button repair — 2026-12-02

Replace queued addHostAccessRequest with a direct popup permissions.request call in the
trusted click stack. Cache only the active normal tab ID/origin before enabling Allow;
refresh/invalidate that selection on tab/window/navigation events and show the origin.
Add narrowly scoped activeTab so invoking the toolbar action exposes the current URL
without broad tabs/history access. Keep optional HTTP(S) hosts and never request an
all-sites grant. The worker must still require persistent optional host permission;
activeTab alone does not permit mounting or authorize a shell/overlay. The existing
empty-payload site.requestAccess runtime command verifies permission and injects only
the current authorized document; it no longer opens a browser request.

Report denial or API failure explicitly across view polling, leave the room intact and
offer retry. Restricted pages remain disabled. Browser regressions must invoke the real
toolbar popup and click the app button; earlier fixtures activated optional permissions
directly and concealed the broken user flow. Chrome's own management API may preapprove
the dialog in disposable profiles, but the app must perform the optional permission
activation from the actual trusted button click. Keep test-only CDP flags out of builds.


Popup window selection follow-up (2026-12-02): resolve the normal window containing the
popup with chrome.windows.getCurrent, rather than getLastFocused plus a focused flag.
Chrome's current and focused windows are distinct concepts; popup selection must remain
valid when its owning normal window reports unfocused. Incognito/non-normal contexts
remain unavailable. This changes only permission-target discovery; background document
ownership retains its strict focused-normal-window and persistent-grant requirements.
If rebuilt popup code runs against a still-loaded old manifest without activeTab, show
an explicit extension-reload instruction. Native fixtures cover this stale-manifest
transition and reloading the same package identity. Actual Windows focus behavior has
not been directly observed in this development environment.


## Canvas switch and continuous square frame — 2026-12-03

Place a keyboard-accessible Canvas enabled switch beside the brand/subtitle in the popup
header, above a separator, without a visible label/state/helper paragraph. Keep one fixed
local Boolean display preference, independent of room storage/membership. Missing data
preserves the prior enabled default. Disabling persists first, revokes current view
leases and gates SiteAccess.current/inject before and after asynchronous discovery;
focus/navigation/view-read retries cannot recreate the hidden shell. Re-enabling requires
the ordinary current-document/persistent-host checks. Unusable display preferences fail
hidden without taking away popup Leave or room recovery. Serialize writes and synchronize
other open popups through trusted storage notifications and a closed read command.

Use a single square6px frame around the iframe, with transparent joined edge hit areas
covering corners. Preserve pointer capture, keyboard arrow movement and local position
storage. Remove visible branding and Leave from the overlay; Leave is popup-only in
both UI and runtime authorization. Compact layout opens generic extension controls.
Verify off across focus/tabs/reload/browser restart, independent partner visibility,
preserved drawing/position, corrupt local preference recovery, popup Leave, square
geometry and all edge/corner dragging. Rebuild and publish the client promptly, then
complete the broader checks as requested by the owner.

Session mount correction: the view predicate requires both local visibility and a
retained admitted room with no outstanding creator invitation or failed deletion.
Apply it to discovery, current sender authority and every forced/automatic injection.
Membership admission schedules the first mount without requiring a popup; loss of that
membership revokes shell/child leases and removes the view. Retained recovery/error
states keep their locked controls; a switch alone never grants session authority.
