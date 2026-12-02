# Tasks: Server Connection for Shared Drawing

**Feature**: `002-server-connection`; current Git branch: `main`.
**Input**: [plan](plan.md), [spec](spec.md), [research](research.md), [data model](data-model.md), [service protocol](contracts/service-protocol.md), [extension runtime](contracts/extension-runtime.md), [deployment](contracts/deployment.md), [migration/validation](contracts/migration-validation.md), [quickstart](quickstart.md).
**Governance**: [Constitution v4.0.0](../../.specify/memory/constitution.md).
**Status**: Phase9 remediation implemented and AI-reviewed at `73b1e23`;72/77 tasks completed. T062 now includes real-origin production WSS verification at fluffyvas.site; see deployment evidence. The complete Linux pipeline passed144 cases plus both package audits, including all new deployment/terminal/status regressions. The earlier `4ca457f` review is historical; convergence follow-up evidence supersedes its broad completion claims. T065/T066 retain final pipeline/configuration reconciliation; T068 retains unverified provider-side exclusions, and T069/T070 retain actual physical-network/participant observations. See [evidence](../../docs/evidence/server-connection.md) for exact completed checks and limits.

Tests are included because the specification explicitly requires observable success/failure scenarios and measurable acceptance, reinforced by constitution V. For each changed behavior, write its tests before implementation, demonstrate the relevant failure, then implement and run them. Use synthetic data and sanitized aggregate output. A checkbox means the described work and its verification actually completed; unavailable host, physical-network or usability observations remain unchecked with the missing prerequisite recorded.

## Format and paths

Every task uses `- [ ] Tnnn [P?] [USn?] Description with file paths`. Paths are repository-relative; linked field definitions are feature-relative. `[P]` identifies disjoint work within the prerequisite stage specified below; it never overrides dependencies or permits concurrent edits to a shared file. Unmarked implementation tasks run sequentially by default.

A field citation names every constrained field governed by that definition; constraints are inherited, not redefined here. `Receipt` is the exact `Member.lastReceipt` structure in data-model §1; `paired round` is the exact unnamed record introduced by “One in-flight paired round” in §3. `installation`, `migration`, `admissionLimits` and `ended` are the literal fixed-key records in §4. The wire-only Grant/Operation/envelopes, runtime records and deployment limits are governed by their linked contracts, not invented data-model entities. Nested `MemberRecord.outstanding.*` paths resolve to its exact inline record in §4.

## Phase 1: Setup — shared project and fixtures

**Goal**: Build/test scaffolding for the separate service without changing the installed product transport.

- [X] T001 Create the private npm workspace and pinned server-only dependencies in `package.json`, `package-lock.json`, `server/package.json`, `server/tsconfig.json` and `shared/tsconfig.json`; adapt `tsconfig.json`/`tsconfig.test.json` to isolate Node, shared and Chrome/DOM types and declare the quickstart build/test/start/check-config/init-key scripts. Follow plan Technical Context, including the typed SQLite compatibility import; add no framework or cloud SDK.

- [X] T002 [P] Add separate ESM service build and subprocess test runners in `scripts/build-server.mjs` and `scripts/test-server.mjs`; honor the pinned project Node runtime, include only service production inputs, and make missing future entries fail clearly rather than report a placeholder pass. Depends on T001.

- [X] T003 [P] Create owned synthetic service/TLS/SQLite and native-browser fixtures in `tests/fixtures/service.ts` and `tests/fixtures/service-client.ts`, and adapt `scripts/build-test-extension.mjs` for their private build-time endpoint. Include disposable databases/profiles, explicit test-CA trust with hostname validation, fault points, network delay and teardown. Keep loopback WS injection test-only and exclude captures/profiles/secrets from output. Depends on T001.

- [X] T004 [P] Add reproducible legacy-build provenance and same-path upgrade setup in `tests/fixtures/legacy-extension.ts` and `tests/fixtures/legacy-extension.json` from source `3c41ef9`; retain a source/hash check, keep assets test-only and never import legacy production authority into the new service. Depends on T001.

**Checkpoint**: Workspace and fixtures compile; no public resources have been bought or deployed. T002–T004 may run together after T001.

## Phase 2: Foundation — blocking validation, storage and transport

**Goal**: Establish closed boundaries, transactional storage and upgrade fencing before any user-story integration. Every story depends on this phase.

### Tests

- [X] T005 [P] Add primitive, canonical digest, bounded JSON and v2 registry tests in `tests/unit/service-schemas.test.ts` and `tests/unit/runtime-v2.test.ts`; cover unknown/extra/duplicate/prototype fields, unsafe numbers, bad UTF-8/text sizes/depth/arrays, maximum snapshots and separation of local/service commands.

- [X] T006 [P] Add real SQLite boot/transaction/hot-journal, configuration/TLS and socket-limit tests in `tests/server/foundation.test.ts` and `tests/server/limits.test.ts`; verify effective pragmas, rollback/no pre-commit success, record corruption, all configured resource caps, slow consumers, ordinary/control quota separation, invalid certificates/reload and fixed transport options using T003. The production launcher single-writer check belongs to T063. Add grant epoch/clock-guard checks in `tests/server/grants.test.ts`: fresh generations across process starts with unchanged signing key/empty store, no restored epoch, MAC rejection when its generation is altered, and latched same-process rollback after all rooms are deleted.

- [X] T007 [P] Add native IndexedDB upgrade and local-limit tests in `tests/contract/room-migration.test.ts`; use T004 for active/pending/corrupt legacy states, versionchange/old-writer fencing, preserved identity/preferences/sentinels and purge failure with zero upload. Exercise native storage/versionchange contexts at this phase; full-extension teardown/reload checks run through T017 and the actual upgrade observations in T070, rather than being inferred from a schema-only fixture.

### Implementation

- [X] T008 Implement platform-neutral primitives, canonical hash domains and grid/receipt validation in `shared/primitives.ts`, `shared/canonical.ts` and `shared/grid.ts`; use the service contract preimages and data-model definitions [`GridState.revision`, `GridState.hash`, `GridState.pixels`](data-model.md#1-current-room-record), [`Receipt.counter`, `Receipt.operationId`, `Receipt.operationDigest`, `Receipt.revision`, `Receipt.hash`, `Receipt.cells`](data-model.md#member). Keep the isolated-world digest fallback when needed; do not import Node/Chrome capabilities into shared modules.

- [X] T009 Implement exact service frame and server record schemas in `shared/service-schemas.ts` and `server/src/records.ts`, including room/member cross-field consistency and finite unions from the service contract. Canonical fields: [`RoomRecord.v`, `RoomRecord.roomId`, `RoomRecord.phase`, `RoomRecord.createdAt`, `RoomRecord.invitationExpiresAt`, `RoomRecord.invitationHash`, `RoomRecord.grantNotAfter`, `RoomRecord.creator`, `RoomRecord.partner`, `RoomRecord.joinDeadline`, `RoomRecord.lastMutualAt`, `RoomRecord.recoveryUntil`, `RoomRecord.head`, `RoomRecord.confirmed`, `RoomRecord.lastSeenWall`](data-model.md#1-current-room-record); [`Member.memberId`, `Member.installationId`, `Member.tokenHash`, `Member.requestId`, `Member.requestHash`, `Member.lastAttempt`, `Member.lastCounter`, `Member.lastReceipt`, `Member.retryRequired`](data-model.md#member). Validate persisted input as well as received input before use.

- [X] T010 Adapt the finite local v2 registry and safe numbered native-Port types in `src/protocol/runtime-validation.ts`, `src/protocol/model.ts`, `src/protocol/message-window.ts` and `src/protocol/runtime-client.ts` to contracts/extension-runtime.md; preserve actual-sender admission, separate bootstrap envelope, bounds, reserved Leave capacity and spent numbers after sensitive-result eviction.

- [X] T011 Implement strict environment/origin/extension-ID configuration and direct HTTPS TLS handling in `server/src/config.ts`, `server/src/tls.ts` and `server/src/main.ts`; fixed WSS route/subprotocols only, application HTTP 404, standard validation, safe certificate reload, non-identifying errors and no plain production entry. Use contracts/deployment.md; do not configure a public host here.

- [X] T012 Implement the one-owner SQLite store in `server/src/store.ts`, with app-fixed row mapping per [data-model §1: `rooms.roomId`, `rooms.body`](data-model.md#1-current-room-record), effective storage settings and explicit synchronous transactions per §5. Implement metadata schemas/reservations without eviction using [`PrepareRecord.requestId`, `PrepareRecord.requestHash`, `PrepareRecord.grant`, `PrepareRecord.expiresAt`, `PrepareRecord.committed`](data-model.md#2-admission-and-terminal-metadata) and [`EndRecord.roomId`, `EndRecord.creatorId`, `EndRecord.partnerId`, `EndRecord.creatorTokenHash`, `EndRecord.partnerTokenHash`, `EndRecord.endedAt`, `EndRecord.rejectUntil`](data-model.md#2-admission-and-terminal-metadata). Boot recovery/purge precedes bind; failed commits return no success; do not retain drawing history.

- [X] T013 Implement expiry checks/sweep, unsafe-clock handling, terminal-slot reservation accounting and bounded admission/socket/message/cell limits in `server/src/expiry.ts` and `server/src/limits.ts` from data-model §5 and contracts/deployment.md. Recheck before every effect/read; reserve deletion capacity, fail closed on storage errors and keep ordinary/control opening budgets independent. Implement process-global grant epoch/signing helpers in `server/src/grants.ts` and the guard in `server/src/expiry.ts`, following [data-model `GrantEpoch.generation`, `GrantEpoch.lastSeenWall`, `GrantEpoch.clockUnsafe`](data-model.md#3-volatile-process-state); initialize before bind, never restore its generation, check it independently of room rows and never clear a rollback latch merely by correcting the clock.

- [X] T014 Implement bounded WSS transport and numbered socket windows in `server/src/socket.ts`, reusing T009/T011–T013; enforce the service contract transport options with the narrow missing-option type, authentication deadline, source/global quotas, priority control dispatch, duplicate-result scopes, backpressure and callback fencing. Raw frames/addresses/exceptions must not enter logs.

- [X] T015 Implement atomic legacy purge and local identity/admission-window conversion in `src/identity/migration.ts`, `src/identity/database.ts`, `src/identity/installation.ts` and `src/identity/local-admission.ts`. Govern fixed-key fields by [`installation.v`, `installation.id`](data-model.md#4-local-installation-state), [`migration.version`, `migration.complete`](data-model.md#4-local-installation-state) and [`admissionLimits.v`, `admissionLimits.lastSeenWall`, `admissionLimits.generationStarts`, `admissionLimits.invalidJoins`](data-model.md#4-local-installation-state); do not reset limits on restart, hydrate certificates, delete unrelated records or mark migration complete after failure. Run T005–T007 before opening new participation.

**Checkpoint**: Foundation checks pass against real storage/native boundaries. Old session material cannot become new server credentials. Story work starts only after T005–T015.

## Phase 3: US1 — Invite One Partner Through the Service (P1)

**Goal**: One private invitation admits one other installation; two synchronized members reach truthful readiness without a reply handoff.
**Independent test**: Two fresh installations create/share/join, synchronize the same blank canvas and show Connected only after proof; invalid/self/third/cross-room attempts cannot read or mutate room data. Popup reopen returns the identical invitation with unchanged expiry. Public two-network evidence is collected in T069.

### Tests

- [X] T016 [P] [US1] Add admission/service contract tests in `tests/server/admission.test.ts` and `tests/contract/service-admission.test.ts`: grant preparation/commit, lost replies, altered semantic repeats, pre-commit cancellation/replay after metadata GC, first eligible guest, selected-join repeat after invitation consumption and 20 concurrent-join races. Inject malformed/privileged/flood input from a selected member and cross-room outsiders; only the offending member may trigger its room retry barriers, with no effects on unrelated state. Add the U1 regression: Leave -> all room/prepare/end records collected -> restart with unchanged signing key and wall time inside the original grant interval -> reject the old commit and pre-commit end without recreating either record. Test stale prepare-cache rejection without re-signing/renewal, same-process rollback latch/clock correction, and committed-member resume under a new generation with unchanged retention.

- [X] T017 [P] [US1] Add native popup/initial-readiness tests in `tests/e2e/pairing.spec.ts` and `tests/contract/room-runtime.test.ts` for disclosure consent, single room, explicit Copy, popup closure during create/join, same-code restore, input preservation and intent fencing, plus no-ready-on-open, sender separation and real legacy-to-new extension reload with T004. Inject invalid service frames and verify no preference/permission/clipboard/navigation/arbitrary-storage effects. Use the new service fixtures, not RTC substitution.

### Implementation

- [X] T018 [US1] Implement signed prepare/cache/commit and member admission in `server/src/admission.ts` using contracts/service-protocol.md and T012 records. Bind semantic request hashes and independent tokens, persist before responses, consume the invitation atomically, authenticate selected repeats before unused-invitation checks and never initialize a missing room on join/resume. Atomically consume PrepareRecord.committed with first room creation and reject missing-room replay after that marker or prepare metadata was lost; never substitute a blank room. Bind the signed Grant.generation and HMAC preimage to the current process epoch; reject stale grants/cache repeats with ATTEMPT_SUPERSEDED, never re-sign them or reuse their locator, and release only uncommitted old-generation reservations while preserving live-room reservations.

- [X] T019 [US1] Implement the room reducer and minimum safe cancellation/end handlers in `server/src/room.ts`, dispatching from `server/src/main.ts`: serialized membership, higher-attempt replacement, expiry rechecks and pre-commit tombstones with reserved capacity. US1 cancellation must already delete/revoke safely; T047 later integrates every drawing/recovery/pressure branch.

- [X] T020 [US1] Implement initial snapshot/applied synchronization and paired presence in `server/src/presence.ts`, wired to `server/src/room.ts`. Govern [`paired round.roundId`, `paired round.nonce`, `paired round.issuedAt`, `paired round.expiresAt`, `paired round.prefix`, `paired round.connections`, `paired round.answered`](data-model.md#3-volatile-process-state) and the last-completed lease per [data-model §3](data-model.md#3-volatile-process-state); keep renewal separate from a valid prior lease, pin a confirmed prefix and persist mutual-contact issuance only after both current members answer. Opening sockets or lone activity cannot establish readiness.

- [X] T021 [US1] Implement the single durable pending intent and fixed-key journal API in `src/background/room-journal.ts`; follow [`PendingAdmission.v`, `PendingAdmission.kind`, `PendingAdmission.requestId`, `PendingAdmission.installationId`, `PendingAdmission.memberId`, `PendingAdmission.memberToken`, `PendingAdmission.invitationSecret`, `PendingAdmission.invitationHash`, `PendingAdmission.roomId`, `PendingAdmission.grant`, `PendingAdmission.createdAtWall`, `PendingAdmission.attemptStartedAtWall`, `PendingAdmission.workDeadlineWall`, `PendingAdmission.safeExpiryWall`, `PendingAdmission.lastSeenWall`, `PendingAdmission.lastAttempt`](data-model.md#4-local-installation-state). Persist authority before sending, save grant/locator before commit, keep guest invitation secrets transient, reconcile uncertain outcomes and fence cancellation before asynchronous completion.

- [X] T022 [US1] Implement selected-member record validation/atomic promotion in `src/identity/room-record.ts`, following [`MemberRecord.v`, `MemberRecord.roomId`, `MemberRecord.memberId`, `MemberRecord.installationId`, `MemberRecord.role`, `MemberRecord.memberToken`, `MemberRecord.lastAttempt`, `MemberRecord.lastCounter`, `MemberRecord.lastReceipt`, `MemberRecord.outstanding`, `MemberRecord.safeExpiryWall`, `MemberRecord.lastSeenWall`, `MemberRecord.retryRequired`, `MemberRecord.invitationSecret`, `MemberRecord.invitationExpiresAt`, `MemberRecord.head`, `MemberRecord.confirmed`](data-model.md#4-local-installation-state). Persist promotion before sync/proof answers, keep invitation output private and clear consumed material; validate nested outstanding state by the canonical inline definition (implementation continues in T031).

- [X] T023 [US1] Implement the worker WSS client in `src/background/wss-client.ts` with the fixed build endpoint, separate prepare/data/control sockets, numbered exact frames, durable increasing attempts, native-socket fencing, bounded pressure and normal TLS behavior. Expose typed events only; no remote destination or generic browser-command forwarding.

- [X] T024 [US1] Introduce `src/background/room-coordinator.ts` and adapt `src/background/main.ts` and `src/background/runtime-router.ts` to own create/join/read/cancel directly after migration; stop creating/consulting the offscreen owner. Enforce one pending/active room and actual P/S/V authority, independent popup lifetime and no implicit admission replay.

- [X] T025 [US1] Replace manual offer/reply UI in `src/popup/main.ts`, `src/popup/index.html`, `src/popup/copy.ts` and `src/popup/recovery.ts` with consented create/join/read/cancel. Explain service content/address visibility, bearer invitation, retention/external copies and no E2E/identity claim; preserve explicit Copy, managed-field lifetime and typed input on idle reads.

- [X] T026 [US1] Project initial room status/readiness in `src/background/view-state.ts`, `src/content/bootstrap.ts`, `src/overlay/bootstrap.ts` and `src/overlay/status.ts`; update the minimal shell-to-child bootstrap version now, then use exact runtime output shapes and correlated proof, keep popup canvas/lease null and prevent shell access to canvas/secrets. Native view reads may only shorten proof lifetime; returning snapshots alone do not unlock.

- [X] T027 [US1] Run T016/T017 with native extension/service fixtures and record source revision and aggregate admission/readiness outcomes in `docs/evidence/server-connection.md`; verify every US1 acceptance scenario, including reachable cancellation, no extra rooms and no secret diagnostics. Do not describe local fixtures as public-network acceptance.

**Checkpoint**: Invitation/blank-canvas readiness is independently verifiable. This is an admission milestone; useful drawing MVP additionally needs US2. Basic cancellation/expiry protection is already active.

## Phase 4: US2 — Draw Together With Accurate Confirmation (P1)

**Goal**: Both members draw in one service order; pending work stays distinct from partner-applied confirmation.
**Independent test**: Concurrent different/same-cell edits converge; delay partner application and restart after acceptance to prove pending/shared distinctions and exactly-once effects; no solo/offline input.

### Tests

- [X] T028 [P] [US2] Add drawing contract/SQLite cut-point tests in `tests/server/drawing.test.ts` and `tests/contract/service-drawing.test.ts` for revision order, counter gaps/overflow, exact/altered/obsolete repeats, both applied watermarks, bounded pending receipts and restart between commit and reply. Verify accepted-unconfirmed work is preserved.

- [X] T029 [P] [US2] Rebind native drawing/pending tests in `tests/e2e/drawing.spec.ts` and `tests/integration/room-drawing.test.ts` to the service; pause partner application, trigger pointer exit/cancel/focus loss and readiness loss, and assert correct crossed cells, visible pending/discarded work and zero solo queue.

### Implementation

- [X] T030 [US2] Implement ordered drawing/acknowledgement reducers in `server/src/drawing.ts`, integrated into `server/src/room.ts`; persist acceptance before output and advance shared confirmation only after both apply, using [`GridState.revision`, `GridState.hash`, `GridState.pixels`](data-model.md#1-current-room-record) and [`Receipt.counter`, `Receipt.operationId`, `Receipt.operationDigest`, `Receipt.revision`, `Receipt.hash`, `Receipt.cells`](data-model.md#member). Reuse canonical operation hashes, fold receipts in revision order and answer obsolete counters without mutation or fabricated acceptance.

- [X] T031 [US2] Implement durable operation reservation/reconciliation in `src/background/room-operations.ts` and `src/background/room-journal.ts`, following [`MemberRecord.outstanding.counter`, `MemberRecord.outstanding.operationId`, `MemberRecord.outstanding.operationDigest`, `MemberRecord.outstanding.cells`, `MemberRecord.outstanding.acceptedRevision`](data-model.md#4-local-installation-state) and [data-model `MemberRecord.lastCounter`, `MemberRecord.lastReceipt`](data-model.md#4-local-installation-state). Never issue a new actor counter for an uncertain effect; no next submission until shared confirmation.

- [X] T032 [US2] Apply validated patches/full snapshots and checkpoint acknowledgements in `src/background/room-coordinator.ts` and `src/background/wss-client.ts`; recompute hashes, preserve the confirmed base plus accepted head and resolve stored receipts before new work. A service acceptance alone cannot produce a shared label.

- [X] T033 [US2] Adapt `src/overlay/main.ts`, `src/overlay/render.ts` and `src/overlay/pending.ts` to exact runtime snapshots, room epochs and visible pending/shared state; bound unsent preview and discard only provably unsent work with notice. Returning views get current snapshots instead of fragile replay chains.

- [X] T034 [US2] Bind `src/overlay/input.ts` and `src/overlay/palette.ts` to current view lease/two-member readiness and typed draw admission; preserve the established grid/palette, final in-bounds exit segment, terminated held re-entry and local-only color changes. A stale view, locked palette or local control gesture cannot paint.

- [X] T035 [US2] Adapt `tests/e2e/performance.spec.ts` and add `tests/server/drawing-performance.test.ts` for the spec timing envelope and 100 simultaneous-drawing trials; measure acceptance-to-partner application and end-state convergence, including duplicates/recovery. Isolate timing from functional test contention and emit aggregates only.

- [X] T036 [US2] Run US2 functional checks and then its isolated workload/convergence checks; record measured SC-003/004 outcomes and any limits in `docs/evidence/server-connection.md`. Preserve a pending result when the partner has not applied; do not relabel old RTC timing as WSS evidence.

**Checkpoint**: US1+US2 provide a useful local-fixture MVP. It is not public release acceptance; interruption, lifecycle, browsing and final release gates remain required.

## Phase 5: US3 — Understand Interruptions and Recover (P1)

**Goal**: Recover the same room/current drawing with fresh proof and explicit failures, without replayed effects or renewed old lifetimes.
**Independent test**: Lose each participant/service, restart service and full browsers within retention, delay proof delivery, then repeat with expired/missing/corrupt state. Same members/work recover before input; unsafe state stays locked, attempts stop and Retry is explicit.

### Tests

- [X] T037 [P] [US3] Add service recovery/fault tests in `tests/server/recovery.test.ts` for persisted attempt replacement, late old socket callbacks, barriers, crash/restart applied/proof reset, pinned-prefix renewal during continuous drawing, near-expiry admission and no deadline renewal by lone/duplicate traffic.

- [X] T038 [P] [US3] Rebind `tests/e2e/recovery.spec.ts` and `tests/contract/browser-restart.test.ts` to real service/process and full-browser restarts; cover unknown create/join/draw results, outage during each phase, sleep/timer delay, rollback, overlapping retry prevention and truthful explicit errors.

### Implementation

- [X] T039 [US3] Complete authenticated resume/replacement/manual-barrier behavior in `server/src/admission.ts`, `server/src/room.ts` and `server/src/presence.ts` per the service contract; no missing-room initialization, old attempt callbacks or restored persisted readiness. Selected protocol errors lock both retry barriers while rejected outsiders cannot mutate them.

- [X] T040 [US3] Implement unknown-outcome recovery in `src/background/room-coordinator.ts` and `src/background/room-operations.ts`: discover committed creation using saved grant/locator/token, selected join using candidate token and edits from durable receipts/watermarks. Require fresh explicit intent when no effect can safely be resumed; never silently create another room or replay an offline join. After restart, use saved member authority to reconcile a committed room; an absent room with an old-generation grant requires a fresh explicit intent/new requestId and cannot automatically prepare a replacement.

- [X] T041 [US3] Implement one bounded recovery owner in `src/background/room-recovery.ts`, integrated into the coordinator/client: use the contracted attempt schedule/total budget, cancellation fences, explicit Retry after terminal/protocol failure and original retention deadline. Reads/popups cannot start parallel loops.

- [X] T042 [US3] Implement conservative persisted deadline/sleep/clock checks in `src/identity/room-expiry.ts`, `src/background/room-journal.ts` and `src/protocol/clock.ts`; apply [data-model `MemberRecord.safeExpiryWall`, `MemberRecord.lastSeenWall`, `PendingAdmission.workDeadlineWall`, `PendingAdmission.safeExpiryWall`](data-model.md#4-local-installation-state). Cold restart first locks and reconciles; only fresh correlated mutual proof may renew established retention.

- [X] T043 [US3] Complete actionable English recovery/status projection and controls in `src/background/view-state.ts`, `src/protocol/errors.ts`, `src/popup/recovery.ts` and `src/overlay/status.ts`; distinguish known invitation/service/presence/synchronization causes, clear obsolete authoritative errors and keep unknown causes explicit with Retry/Leave.

- [X] T044 [US3] Run 20 recoverable interruptions and the 100 no-readiness input attempts from SC-002/006 with T037/T038; record source/configuration, deadlines, preservation/discard outcomes and aggregates in `docs/evidence/server-connection.md`. Missing/unsafe state must remain locked with a fresh-invitation action.

**Checkpoint**: Recoverable interruptions retain identity/work without false readiness; unsuccessful work produces a bounded actionable result. No recovery path extends retention by itself.

## Phase 6: US4 — Leave and Expire Predictably (P1)

**Goal**: Either member can terminate locally and remotely with precise acknowledgement and deletion scope, including under load/offline.
**Independent test**: Leave from both roles online/offline and during admission/recovery/drawing, replay delayed work, fill ordinary queues, force storage failure and observe actual expiry. Cleared access never resumes; no remote deletion is claimed without evidence.

### Tests

- [X] T045 [P] [US4] Add terminal/control contract tests in `tests/server/termination.test.ts` and `tests/contract/room-termination.test.ts`: both roles, live/ended/missing state, expired optional grant with valid member token, owner end before commit, cancelled late join, old grant after GC, metadata reservation exhaustion and priority control under ordinary pressure. Include live/ended member-token authentication with a stale-generation optional grant, and reject missing-room pre-commit termination from that same stale grant without inserting a marker.

- [X] T046 [P] [US4] Adapt privacy/lifecycle checks in `tests/integration/privacy-lifecycle.test.ts` and add `tests/e2e/leave.spec.ts`; force local/server cleanup failure, offline Leave, popup close and delayed results, inspect synthetic fixed-key records/caches and assert acknowledgement scopes, no resurrection or sensitive output.

### Implementation

- [X] T047 [US4] Complete atomic end and idempotent repeat authentication in `server/src/room.ts` and `server/src/admission.ts`, using [`EndRecord.roomId`, `EndRecord.creatorId`, `EndRecord.partnerId`, `EndRecord.creatorTokenHash`, `EndRecord.partnerTokenHash`, `EndRecord.endedAt`, `EndRecord.rejectUntil`](data-model.md#2-admission-and-terminal-metadata). Authenticate selected live/ended member authority before optional old grants; require a valid matching grant only for missing pre-commit state. Delete room grids/access/caches before acknowledgement, notify the other member and release reserved capacity without waiting for drawing ACKs. An optional stale grant generation must not override valid selected-member authority; require current-generation authorization only in the missing-room pre-commit branch.

- [X] T048 [US4] Implement terminal local fences, durable purge and non-content markers in `src/background/room-journal.ts`, `src/background/room-coordinator.ts` and `src/identity/room-record.ts`, following [`ended.v`, `ended.entries`](data-model.md#4-local-installation-state), [`EndEntry.roomId`, `EndEntry.localEndedAt`, `EndEntry.rejectUntil`, `EndEntry.deletion`](data-model.md#4-local-installation-state). Hold copied control credentials only for the contracted bounded attempt, then erase them; no reusable authority remains after successful local clearing.

- [X] T049 [US4] Integrate cancel/Leave results, native-channel result scopes and DOM clearing in `src/background/runtime-router.ts`, `src/protocol/runtime-client.ts`, `src/protocol/message-window.ts`, `src/popup/main.ts` and `src/overlay/main.ts`; sensitive late responses cannot repopulate content. Report local failure separately from unconfirmed remote deletion; retain external-copy explanations and available local controls.

- [X] T050 [US4] Complete expiry/GC and deletion-failure paths across `server/src/expiry.ts` and `src/identity/room-expiry.ts`; apply [data-model storage/clock rules](data-model.md#5-storage-clocks-and-erasure) to invitation, pairing, mutual-contact, metadata and inactive-startup cases. Retry bounded cleanup without serving expired data or refreshing markers; distinguish logical deletion from forensic erasure.

- [X] T051 [US4] Rework `tests/release/retention-expiry.spec.ts` for a real elapsed invitation/recovery retention observation, offline components and process restart after expiry; inspect only disposable synthetic storage and clear test artifacts. A clock-advanced unit check must never count as actual-time evidence.

- [X] T052 [US4] Run US4 automated/fault/pressure cases and the actual elapsed local retention check; record FR-024/025 deadlines, deletion scopes and storage/log inspection outcomes in `docs/evidence/server-connection.md`. Keep any failed or unperformed observation open instead of inferring deletion from UI.

**Checkpoint**: Complete lifecycle behavior is verified with scope-aware claims; terminal results and old codes cannot restore local or service authority.

## Phase 7: US5 — Preserve Browsing and Local Settings (P2)

**Goal**: The same room follows browsing while page isolation, movement, local preferences and permission behavior remain intact.
**Independent test**: While the partner draws, switch/reload tabs, scroll, drag every edge, zoom/resize, visit restricted pages and revoke/regrant access. Exactly one authorized view can edit, partner settings stay unchanged, and unrelated pages remain untouched.

### Tests

- [X] T053 [P] [US5] Rebind native continuity/site tests in `tests/e2e/tab-continuity.spec.ts` and `tests/e2e/site-access.spec.ts` to the service; assert room/member continuity, old document/view rejection, returning snapshots/fresh proof, no auto permission prompts and independent popup operation without an overlay.

- [X] T054 [P] [US5] Rebind geometry/hostile-page/accessibility checks in `tests/e2e/placement.spec.ts`, `tests/e2e/hostile-page.spec.ts` and `tests/e2e/accessibility.spec.ts`; exercise four handles, exit/cancel/focus, compact/zoom/resize, local preferences, keyboard/text cues and zero unrelated DOM/browser effects.

### Implementation

- [X] T055 [US5] Adapt `src/background/active-view.ts`, `src/background/view-leases.ts` and `src/background/view-state.ts` to the worker room epoch and exact current native document; revoke obsolete authority before new editing and provide the current accepted/confirmed snapshot with conservatively re-anchored proof on return.

- [X] T056 [US5] Preserve/adapt isolated shell/bootstrap and placement in `src/content/bootstrap.ts`, `src/content/shell.ts`, `src/content/placement.ts`, `src/overlay/movement.ts` and `src/overlay/compact.ts`; use runtime v2 bootstrap/lease gates without reading unrelated page content or treating remote values as DOM operations. Keep existing geometry fixes unless a test demonstrates a required change.

- [X] T057 [US5] Bind local preference/site commands in `src/background/preferences.ts`, `src/background/preference-commands.ts`, `src/background/site-access.ts` and `src/popup/site-access.ts` to the runtime contract; shell writes position only, bound ready controls change color, service/peer cannot change settings and permission loss removes the overlay without ending the room.

- [X] T058 [US5] Complete local-only UI integration in `src/overlay/bootstrap.ts`, `src/overlay/main.ts`, `src/overlay/palette.ts` and `src/popup/main.ts`: preserve preferences across navigation/Leave/upgrade, enforce one view, keep status/permission states independent and verify all controls are named, keyboard accessible and not color-only.

- [X] T059 [US5] Run the 30 tab/reload and 20 scroll trials with native Chrome and T053/T054; record usability-after-return timing, scroll drift, unintended-cell counts, preference preservation and isolation outcomes in `docs/evidence/server-connection.md` against SC-005.

**Checkpoint**: All five story acceptance groups have their own repeatable checks. Remaining packaging, operational and real-user/network evidence is cross-cutting and mandatory before release.

## Phase 8: Polish, removal and release verification

**Goal**: Ship one reviewed transport, with honest evidence and an operable self-hosted service. No task below authorizes buying infrastructure.

- [X] T060 Remove retired production modules/assets in `src/offscreen/`, `src/background/coordinator-link.ts`, `src/background/offscreen-owner.ts`, `src/protocol/manual-codec.ts`, `src/protocol/peer-validation.ts`, `src/protocol/handshake.ts`, `src/protocol/sequencer.ts`, `src/protocol/follower.ts`, `src/protocol/recovery.ts`, `src/protocol/effects.ts` and obsolete identity certificate/session/replay modules per contracts/migration-validation.md. Remove imports/RTC authority, preserving necessary shared primitives and the guarded legacy purge only.

- [X] T061 Replace remaining RTC/offscreen/certificate test assumptions in `tests/unit/`, `tests/integration/`, `tests/contract/` and `tests/fixtures/extension.ts`, `tests/fixtures/native-harness.ts`, `tests/fixtures/paired-ui.ts`; remove `tests/fixtures/controlled-rtc.ts` and `tests/fixtures/native-rtc-factory.ts` after service faults replace their behavioral coverage. Keep only the isolated pinned legacy upgrade fixture, never production dual mode.

- [X] T062 [P] Update `scripts/build.mjs`, `scripts/build-test-extension.mjs`, `scripts/check-build.mjs` and `scripts/audit-extension.mjs`, and add `scripts/audit-server.mjs`: require one real configured origin in production, exact WSS CSP, preserve extension identity, remove offscreen resources/permission and old STUN/no-WebSocket assertions, reject RTC/FV1/plain-WS/fetch/test hooks/diagnostics. Verify the private build endpoint from T003 remains test-only, and exercise production WSS in `tests/e2e/extension-load.spec.ts` without assuming a new service host permission.

- [X] T063 [P] Provide `server/bin/start.sh`, `server/deploy/fluffyvas.service`, `server/deploy/cert-renew-hook.sh`, `server/src/check-config.ts` and `server/src/init-key.ts` per the deployment contract: shared lifetime flock, unprivileged direct TLS, protected key/cert ownership, safe renewal/reload, effective storage/resource checks, no secret output or silent key overwrite. Add process/config and competing-writer startup checks in `tests/server/deployment.test.ts`; do not touch a real host in this repository task. Verify each launch initializes a fresh non-restored generation before bind with the same key file; process restart must preserve existing membership tokens/deadlines while invalidating outstanding creation grants.

- [X] T064 [P] Update `README.md` and create `docs/server-operations.md` and `docs/server-data-flow.md` with the single authoritative data flow, privacy/admission/retention explanation, existing-host prerequisites, command/config setup and failure/renewal/cleanup runbook. Preserve historical feature001 evidence as history, not current instructions or WSS proof.

- [ ] T065 Wire every quickstart command into `package.json`, `scripts/test-unit.mjs`, the resulting test runner scripts, `playwright.config.ts` and `.github/workflows/ci.yml`; run shared/server/native/upgrade functional checks and both package audits before isolated performance. Configure the non-secret actual origin via repository variable, disable sensitive CI artifacts, and keep actual public-network/usability gates separate from localhost CI.

- [ ] T066 Run the complete implemented quickstart functional/build/audit pipeline, then isolated timing/capacity/flood/slow-consumer suites; record actual revisions/configuration and measured limits in `docs/evidence/server-connection.md`. Include all service resource bounds and parser/transport options; a safety room cap is not a measured throughput claim.

- [X] T067 Perform and record changed-path AI security review in `docs/security/server-connection-review.md`: trace peer/service/page/native input through validation to every effect, review token admission/storage/TLS/permissions/logging/terminal pressure and truthful UI, cite exact source revision and test/code evidence, and list limitations. Resolve release-blocking findings and rerun affected checks; human sign-off is not required.

- [ ] T068 Using supplied authorized existing-host/DNS/certificate inputs, validate the actual public service against `docs/server-operations.md` and contracts/deployment.md; record host clock, public TLS/renewal, restart, backup/snapshot/swap/dump exclusions and deletion configuration in `docs/evidence/server-connection.md`. Keep this task unchecked if inputs or authority are absent; do not buy/provision infrastructure, enable hidden recovery history or weaken TLS.

- [ ] T069 On two actual computers/networks without a usable direct path, exercise create/join/draw/interruption/Leave over the configured public WSS endpoint and normal Chrome trust; record sanitized results/configuration in `docs/evidence/server-connection.md`. Verify no direct fallback and service reachability; localhost profiles cannot satisfy this observation.

- [ ] T070 Collect the first-time pairing and status-comprehension observations for SC-001/009, and complete ten real same-identity upgrade trials for SC-010; record actual counts, timings, browser/OS/source, preserved preferences and zero legacy upload in `docs/evidence/server-connection.md`. Do not invent participants or mark these observations complete from scripted UI checks alone.

- [X] T071 Reconcile implemented commands/behavior with `specs/002-server-connection/quickstart.md`, `README.md` and `docs/evidence/server-connection.md`; link the security review, map every FR/SC to actual evidence and retain all failed/unperformed release gates explicitly. Mark only actually completed tasks; release is blocked by a capability escape, sensitive disclosure, false readiness/deletion or missing mandatory acceptance evidence.

## Dependencies and execution order

- Phase 1 precedes Phase 2; Phase 2 blocks every story. T002–T004 share only the completed T001 workspace. T005–T007 are independent test files after Phase 1; implement T008–T015 in order and run their affected checks before story integration.
- Default implementation order is **US1 → US2 → US3 → US4 → US5**, preserving one coordinated worker/service authority. These stories are independently *testable increments*, not independent copies of the transport. US1 establishes admission/proof; US2 adds drawing; US3 needs persisted drawing to exercise recovery; US4 closes lifecycle races across those flows; US5 verifies the preserved browsing interaction against them.
- Per-story test tasks form an independent pair before that story's implementation (T016/T017, T028/T029, T037/T038, T045/T046, T053/T054). They may run in parallel using isolated databases/profiles. Later phases may reuse completed helpers, never concurrently mutate them.
- Within each story: tests → records/reducers → worker/client → native UI → independent verification. Safety infrastructure is never postponed to a final “hardening” pass: admission, validation, clocks, basic expiry/cancel and bounded control are prerequisites or US1 behavior.
- Phase 8 follows all five stories. T060/T061 remove obsolete paths together as a coherent migration; then T062–T064 may run in parallel in disjoint files. T065 joins their outputs; T066 validates them; T067 reviews the resulting revision. Findings require their affected checks/review to be refreshed. T068/T069 require actual authorized public-host inputs; T070 requires actual observations; T071 records their true status.
- Every commit is pushed immediately, following the owner's standing instruction. Commit only coherent changes whose relevant checks were actually run. No task can bypass a failed constitutional gate to produce a green checklist.

```text
Setup (T001–T004)
  -> Foundation (T005–T015)
  -> US1 (T016–T027)
  -> US2 (T028–T036)
  -> US3 (T037–T044)
  -> US4 (T045–T052)
  -> US5 (T053–T059)
  -> Removal / audits / operations (T060–T065)
  -> Verification / AI review (T066–T067)
  -> Actual host / networks / people / upgrade observations (T068–T070)
  -> Evidence reconciliation (T071)
```

## Parallel execution examples

Run only after the prerequisite phases above; these examples schedule tasks, not extra application commands or automatic agent delegation.

| Story | Disjoint work that may run together | Join point |
| --- | --- | --- |
| US1 | T016: service/admission contracts; T017: native popup/readiness checks | T018 implementation, then T027 verification |
| US2 | T028: reducer/storage-cut contracts; T029: native drawing/pending checks | T030 implementation, then T036 verification |
| US3 | T037: service restart/proof cases; T038: browser recovery cases | T039 implementation, then T044 verification |
| US4 | T045: service termination/control cases; T046: native cleanup/privacy cases | T047 implementation, then T052 verification |
| US5 | T053: tab/site continuity; T054: geometry/page/accessibility | T055 implementation, then T059 verification |

Additional opportunities: T002/T003/T004 after workspace setup, T005/T006/T007 after fixtures, and T062/T063/T064 after legacy removal. Shared `room.ts`, coordinator, journal, runtime and evidence files stay serial even when story tests are parallel.

## Requirements and contract coverage

| Requirement / criterion | Implementing tasks and validation |
| --- | --- |
| FR-001–005; SC-001, SC-007, SC-010 invitation portion | T008–T026; admission races T016/T017/T027; actual pairing T069/T070 |
| FR-006–009; SC-003/004 | T028–T036; no-ready cases T044; physical path T069 |
| FR-010–015; SC-002/006 | Initial proof T020/T026; recovery T037–T044; status comprehension T070 |
| FR-016–019; SC-005 | Runtime boundary T010; preserved UI/authority T053–T059 |
| FR-020/021/022/023; SC-007 | Disclosure T025; schemas/storage/transport T005–T015; native boundaries T017/T054; audits/limits/review T062/T066/T067 |
| FR-024–026; SC-008 | Safe base T012/T013/T019; complete lifecycle T045–T052; host retention T063/T068 |
| FR-027; SC-009 | English/actionable UI T025/T026/T043/T058; accessibility T054; actual comprehension T070 |
| FR-028; SC-010 | Legacy fixture T004; upgrade/native fence T007/T015; removal T060/T061; real upgrade observations T070 |
| Service contract | Exact schemas T008/T009; transport T014/T023; admission T018/T019; presence T020; edits T030/T032; recovery T039–T042; end T047 |
| Runtime contract | Registry T010; authority/routing T024/T026; drawing T031–T034; scoped clearing T048/T049; views/settings T055–T058 |
| Deployment contract | Configuration/storage/limits T011–T014; launcher/TLS/runbook T063/T064; real host T068 |
| Migration/validation contract and quickstart | Upgrade T004/T007/T015; new evidence per story; removal/audits/pipeline T060–T066; observed gates T068–T071 |

All constrained model fields are explicitly cited in implementing tasks: current rooms/members T009; grid/receipts T008/T030; prepare/end metadata T012/T047; volatile GrantEpoch T013 and paired round T020; installation/migration/admission limits T015; pending intent T021; selected local member T022; nested outstanding operation T031; terminal local records T048. Cross-field, retention, transaction and cleanup rules remain governed by those same canonical sections.

## Implementation strategy

1. Complete setup/foundation without shipping a second production transport. Keep temporary test/build state private and release packaging unavailable until the single WSS path passes audits.
2. Validate US1 as an invitation/blank-readiness milestone, then US2 as the **first useful MVP** (two people connect and draw). Use local fixtures for development; this milestone does not waive lifecycle, recovery, browsing or release obligations.
3. Add US3, US4 and US5 sequentially and rerun their affected earlier acceptance checks. Preserve recent pointer, cancellation, stale-error and popup restoration fixes rather than rewriting unrelated UI.
4. Remove old RTC/offscreen authority and obsolete assertions, finish packaging/operations and run the complete new pipeline. Record an AI review of the changed paths at the actual source revision.
5. Validate the supplied existing host, public WSS/two-computer path, actual elapsed retention and human usability/real-upgrade criteria. Missing resources or observations remain explicit unchecked release prerequisites; never rent infrastructure or fabricate evidence to finish a task list.
6. Reconcile the quickstart and evidence to actual behavior. The tasks command only generates this work list; it installs no dependencies, changes no application behavior and deploys no service.


## Phase 9: Convergence

**Assessment**: Present-code assessment against the feature spec, plan, all T001–T071 and constitution 4.0.0. Outcome: `tasks_appended`; four CRITICAL constitutional contradictions, one HIGH partial implementation and one HIGH missing validation path. Earlier completion markers are preserved; they do not waive the remaining work below. No application code was changed during this assessment. Existing actual-host, physical-network and participant-observation gates remain tracked by T068–T070; no infrastructure purchase or provisioning is authorized.

- [X] T072 **CRITICAL — F1: Contain output-pressure failure within the affected room.** Make `Peer.fail()` in `server/src/socket.ts` reentrancy-safe before invoking failure hooks, and update `RoomService.failed()`/notification handling in `server/src/room.ts` so a doomed full-output peer is not recursively notified. A read-only probe filled the actual peer queue with the service failure hook installed and observed `serviceBlocked=true` and an unrelated peer closed. Preserve genuine storage-failure handling while preventing queue/rate/protocol failure in one connection from becoming a global `STORAGE_FAILED`. Add regression coverage in `tests/server/` with two live SQLite/WSS rooms, stalled output and offending-member traffic; verify bounded work, closure/locking of only the affected session, continued readiness and unchanged data in the other room. Rerun the affected pressure/lifecycle checks and refresh security/evidence claims for the corrected source. Per Constitution III/V, FR-015/023, US3/AC7, T014/T016/T023/T066 (contradicts).

- [X] T073 **CRITICAL — F2: Report and fence local purge failures after remote termination.** Handle rejection from `journal.end('acknowledged')` in the `room.ended` branch of `src/background/room-coordinator.ts`, with explicit terminal fencing before asynchronous cleanup, released volatile sensitive state, a published locked `STORAGE_FAILED`/failed-local-deletion outcome within five seconds, and an accessible repeat Leave action. Distinguish acknowledged service deletion from unconfirmed local clearing; do not claim failed persistent deletion succeeded. A read-only fault probe currently leaves the old phase/member intact and publishes no change or error after the journal rejects. Add native IndexedDB failure checks in `tests/contract/`/`tests/e2e/` for notified termination of either role, delayed frames, view/cache clearing and successful subsequent local cleanup without room resurrection. Rerun affected lifecycle/privacy checks and refresh their security/evidence claims. Per Constitution II/IV/V, FR-010/024/026, US4/AC1/AC4, T046/T048/T049 (contradicts).

- [X] T074 **CRITICAL — F3: Serialize Retry with preparation and terminal Leave.** Update retry/prepare/recovery/Leave ownership in `src/background/room-coordinator.ts` to reject or coalesce Retry while Leave or another retry intent is pending, retain a single attempt owner throughout asynchronous journal/preparation work, and prevent obsolete callbacks from publishing state after termination. A read-only deferred-journal probe currently accepts Retry during Leave and finishes in `error` with `retryRequired=true` after membership was cleared. Add concurrent native-view tests in `tests/contract/`/`tests/e2e/` for Retry versus Leave, simultaneous Retry during pending preparation, delayed successes/failures and repeated Leave; verify no overlapping recovery, no resumed ended access, no stale state updates and no Retry offered without recoverable membership/intent. Rerun affected recovery/lifecycle checks and refresh review/evidence. Per Constitution I/V, FR-005/012/024, US4/AC6, T040/T041/T048 (contradicts).

- [X] T075 **CRITICAL — F4: Keep connection explanations current and specific to known causes.** Fix status/error provenance and lifetime in `src/popup/main.ts`, `src/popup/recovery.ts`, `src/overlay/status.ts` and the worker/service status projection as needed: a superseded transport/admission error must not remain alongside fresh Connected or completed Leave, while current rejected-input feedback must remain actionable. A read-only probe of the actual popup `apply()` retains `SERVICE_UNAVAILABLE` after a Connected/error-null state. Separate known loss of participant presence from loss of this device's service connection; the current reachable-service/partner-disconnected path must not say it is reconnecting to the service. Keep genuinely unknown causes explicitly unknown, maintain bounded readiness proof and update finite shared schemas/contracts only if required by the chosen status representation. Add native two-view recovery/Leave/error-ordering cases and reachable-service/absent-partner versus unavailable-service checks in `tests/e2e/`/`tests/contract/`; verify popup and overlay explanations and next actions, then refresh status/review evidence. Per Constitution II/V, FR-010/027, US3/AC1/AC2/AC4, plan: preserve stale-error fixes, T043/T058 (contradicts).

- [X] T076 **HIGH — F5: Validate renewed certificates as strictly as startup certificates.** Unify certificate hostname/validity checks currently in `server/src/operations.ts` with `readTls()`/`reloadTls()` in `server/src/tls.ts`; a matching key/certificate pair for the wrong host or outside its validity period must be rejected before replacing the working context. Update `server/deploy/cert-renew-hook.sh` to scope publication to the configured certificate lineage/hostname and preserve a usable prior generation when candidate validation fails. Existing Chrome certificate verification remains enabled; this finding concerns unsafe service renewal and availability, not a client TLS bypass. Add deployment/SIGHUP regressions in `tests/server/deployment.test.ts` for matching wrong-host and expired pairs, valid rotation and retained previous service context after rejection, using controlled time where appropriate. Rerun affected Linux deployment checks and update operational/security evidence. Per plan: direct TLS and safe certificate renewal, FR-015/021, T011/T063 (partial).

- [X] T077 **HIGH — F6: Add an opt-in production-build WSS browser verification path.** Add a real production project/probe in `playwright.config.ts`, `tests/fixtures/extension.ts`, `tests/e2e/extension-load.spec.ts` or a focused production test file, plus the runnable `package.json` command and applicable CI/quickstart wiring. Existing projects all select the private test build, and the current extension-load test never exercises a socket. The new path must load audited `dist/extension`, use its exact configured actual origin with normal Chrome TLS trust, and exercise create/join, fresh two-member readiness, drawing and Leave without endpoint substitution, certificate bypass, production test hooks or extra service host permissions. Require explicit authorized endpoint inputs and report the production run as unperformed when they are missing; never silently substitute localhost. Implementing this path is buildable now, while executing it and recording real public-host/two-computer outcomes remain gated by T068/T069 and the owner's absent-host answer. Keep public validation separate from local CI, sanitize output/artifacts and update evidence only with actual outcomes. Per plan: production WSS/package verification and removal/validation sequence, FR-021, T062/T065/T068 (missing).

**Execution**: Complete T072–T075 before release verification; they share lifecycle/status boundaries and must preserve each other's fences. T076 and T077 then complete the identified operational/validation gaps. Run the affected regressions, refresh T067/T071 review/evidence claims at the resulting source, and run `$speckit-converge` again. Do not mark actual-host, physical-network or human-observation gates complete from local probes.
