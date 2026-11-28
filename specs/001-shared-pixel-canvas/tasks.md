# Tasks: Direct Shared Pixel Canvas

**Feature**: `001-shared-pixel-canvas` | **Date**: 2026-11-28 | **Git branch**: `main`
**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts](contracts/peer-protocol.md) and
[quickstart.md](quickstart.md).
**Governing rules**: [Constitution v3.0.0](../../.specify/memory/constitution.md) and
[document alignment gate](plan.md#document-authority-and-alignment-gate).

This backlog implements the existing design; task generation implements no application
code and claims no passed product tests. All tasks start unchecked. Source paths below
are proposed repository-root paths; feature-document links are relative to this file.
Do not add accounts, application hosting, hidden signaling, TURN, React or a generic
remote-command API while implementing these tasks.

**Tests**: Include the risk-appropriate automated/manual checks explicitly required by
the specification's User Scenarios & Testing / SC-001–SC-012 and constitution principle V.
They verify observable contracts, failure handling and containment. This is not a new
requirement to test trivial reversible edits or to adopt TDD. Story test tasks define
their contract/acceptance cases before the matching implementation; execute and resolve
them at each story checkpoint.

**Format**: `- [ ] Tnnn [P?] [USn?] Description with exact file paths`.
`[P]` means independent files/work after the exact prerequisites below have completed,
not permission to skip dependencies. Story labels keep the spec's original numbers;
priority order is US1, US2, US5 (P1), then US3, US4 (P2).

**Field constraints**: Every field address in the
[data-model task index](data-model.md#task-field-index) is cited by an implementing task.
The index only names existing values; use its canonical definitions and linked schemas
without inventing alternate limits or copying unchanged constraints into this backlog.

## Phase 1: Setup — Shared Infrastructure

**Purpose**: One locally bundled extension package and the documented validation interface.
T002–T004 have disjoint outputs and may run together after T001. T005 joins their outputs.

- [X] T001 Initialize pinned development tooling and all npm scripts from quickstart.md in `package.json`, `package-lock.json`, `tsconfig.json` and `.gitignore`; keep the installed extension free of runtime server/UI-framework dependencies.

- [X] T002 [P] Create the native TypeScript/HTML/CSS bundling pipeline in `scripts/build.mjs`, emitting only `dist/extension` and rejecting missing or remote entry assets.

- [X] T003 [P] Create the MV3 manifest and local entry scaffolds in `extension/manifest.json`, `src/background/main.ts`, `src/offscreen/main.ts`, `src/offscreen/index.html`, `src/popup/main.ts`, `src/popup/index.html`, `src/overlay/main.ts`, `src/overlay/index.html` and `src/content/main.ts`, following plan permissions/CSP/resource exposure.

- [X] T004 [P] Configure compiled TypeScript Node tests, persistent-profile Chromium fixtures and deterministic clock/transport/storage fault seams in `scripts/test-unit.mjs`, `playwright.config.ts` and `tests/fixtures/extension.ts`; create `scripts/build-test-extension.mjs` and `tests/fixtures/native-harness.ts` for locally bundled native-API feasibility checks before application wiring. Test-only entries/bridges must never enter the production bundle; fixture servers are tooling only.

- [X] T005 Add build/load smoke validation in `scripts/check-build.mjs` and `tests/e2e/extension-load.spec.ts`; verify each local entry, minimum Chrome version, resource restrictions and the documented npm command interface before proceeding.

**Checkpoint**: The unpacked scaffold loads and required commands exist; no pairing or
drawing claim is made.

## Phase 2: Foundational — Blocking Prerequisites

**Purpose**: Shared typed models, bounded validators, native persistence, explicit effects,
readiness and local authorization required by all stories. Complete this phase before
story work. A failed certificate-persistence feasibility check must reconcile the design
rather than silently rotate keys or replace the chosen transport.

- [X] T006 Define canonical model types and shared validation constants in `src/protocol/model.ts` and `src/protocol/constants.ts`, plus shared scalar/lexical primitives in `src/protocol/validation.ts` and the base SHA-256 helper in `src/protocol/digests.ts`, keeping wire records separate from local state and typed effects. Model: [data-model.md: Protocol.version, Protocol.idBytes, Protocol.counterMax, Protocol.canvasWidth, Protocol.canvasHeight, Protocol.pixelCount, Protocol.palette, Protocol.paletteColors, Protocol.manualCodeMaxBytes, Protocol.manualJsonMaxBytes, Protocol.sdpMaxBytes, Protocol.candidateMaxCount, Protocol.peerFrameMaxBytes, Protocol.invitationMaxMs, Protocol.recoveryMaxMs, Protocol.proofMaxMs, Protocol.leaseMaxMs](data-model.md#task-field-index).

- [X] T007 [P] Implement the fixed origin-private IndexedDB schema and atomic repository primitives in `src/identity/database.ts`; isolate installation/admission metadata from expiring certificate/session/snapshot/replay records and expose no generic runtime database API.

- [X] T008 [P] Implement all fourteen exact peer payload validators, bounded lexical preflight and canonical-frame normalization in `src/protocol/peer-validation.ts` against contracts/peer-schemas.md; reject unknown/extra/duplicate fields before effects.

- [X] T009 [P] Implement every runtime request/result/event/bootstrap schema and bounded object traversal in `src/protocol/runtime-validation.ts` against contracts/runtime-schemas.md, including sender-specific preference unions and pasted/generated code separation.

- [X] T010 [P] Implement the four exact manual bundle codecs, size/structure/SDP checks, exact decoded-byte offer hashing and import-deadline normalization in `src/protocol/manual-codec.ts` against contracts/manual-pairing.md; perform no certificate/RTC/session side effects in decoding.

- [X] T011 Implement separate bounded peer and runtime number windows, canonical digest comparison, in-flight joins/cached responses and channel-reset fences in `src/protocol/message-window.ts`; valid next-number no-effect messages advance the receive watermark, and repeats cannot refresh authority. Model: [data-model.md: PeerMessageWindow.nextSendMessageNo, PeerMessageWindow.lastReceivedNo, PeerMessageWindow.recentDigests, PeerMessageWindow.generation](data-model.md#task-field-index); [data-model.md: RuntimeChannel.channelId, RuntimeChannel.nextSendMessageNo, RuntimeChannel.lastReceivedNo, RuntimeChannel.recentDigests, RuntimeChannel.inFlight, RuntimeChannel.cachedResults](data-model.md#task-field-index).

- [X] T012 [P] Implement canonical committed-snapshot construction including actor stamps, the blank grid, validated cell application, snapshot digest and operation digest primitives in `src/protocol/grid.ts` and `src/protocol/digests.ts` using the exact FV1/FVO1 encodings in contracts/peer-protocol.md and contracts/peer-schemas.md. Model: [data-model.md: CommittedSnapshot.revision, CommittedSnapshot.grid, CommittedSnapshot.hash, CommittedSnapshot.ownerWatermark, CommittedSnapshot.guestWatermark, CommittedSnapshot.lastOperations](data-model.md#task-field-index).

- [X] T013 [P] Implement injectable clocks, explicit connection phases, challenge-issuance proof expiry and before-input/resumption readiness checks in `src/protocol/clock.ts` and `src/protocol/readiness.ts`; emit issuance-clamped local status validity and fixed typed lock/status effects rather than UI strings from peer data. Model: [data-model.md: Connection.state, Connection.attemptOwner, Connection.generation, Connection.offerDigest, Connection.answerDigest, Connection.challenge, Connection.peerFingerprint, Connection.workDeadline, Connection.appliedRevision, Connection.appliedHash](data-model.md#task-field-index); [data-model.md: PeerProof.nonce, PeerProof.issuedAt, PeerProof.expiresAt, PeerProof.messageNo, SessionStatus.proofExpiresInMs](data-model.md#task-field-index).

- [X] T014 Implement local installation identity and trusted preference persistence in `src/identity/installation.ts` and `src/background/preferences.ts`; preserve local values independently of session deletion and reject offscreen/peer write provenance. Model: [data-model.md: Installation.installationId](data-model.md#task-field-index); [data-model.md: Preferences.position, Preferences.color](data-model.md#task-field-index).

- [X] T015 Implement actual-sender Port authentication, finite worker/coordinator routing and bounded authorized-channel admission in `src/background/runtime-router.ts` and `src/offscreen/runtime-endpoint.ts`; reserve an overlay slot only after validating its mount capability and reconcile unknown outcomes instead of replaying commands.

- [X] T016 Implement the finite protocol-effect boundary in `src/protocol/effects.ts` and `src/offscreen/effect-runner.ts`; locally choose the current session key and allow only typed canvas/status/session-persistence effects, with no peer-to-runtime/browser/page command forwarding.

- [X] T017 Add and run deterministic schema, digest, number-window and deadline boundary tests in `tests/unit/validation.test.ts`, `tests/unit/message-window.test.ts` and `tests/unit/readiness.test.ts`, including exact resource maxima, altered repeats, stale pongs, issuance deadlines and local runtime duplicate opening behavior and delayed status replies/events that cannot extend readiness.

- [X] T018 Implement native per-session certificate creation/load/pin checks in `src/identity/certificates.ts` and prove IndexedDB structured-clone round-trip plus stable replacement-connection fingerprints in `tests/contract/certificate-persistence.test.ts`; a failed browser feasibility check blocks connection work until the design is reconciled. Model: [data-model.md: SessionKey.sessionId, SessionKey.localParticipantId, SessionKey.role, SessionKey.localCertificate, SessionKey.fingerprint, SessionKey.createdAt, SessionKey.retentionDeadline, SessionKey.nativeExpiresAt](data-model.md#task-field-index).

**Checkpoint**: Schema/number/deadline tests and native certificate persistence pass.
No story may bypass the finite validators or the local sender/capability boundary.

## Phase 3: US1 — Pair Without Hosted Infrastructure (Priority: P1)

**Goal**: Two selected people complete manual offer/reply exchange and see the same
initialized blank canvas only after native key proof, synchronization and live readiness.

**Independent test**: On two native peers/profiles, complete both handoffs through the
trusted popup and inspect the authorized initial view. Missing/self/third/expired peers
stay denied, human waiting is distinct from connection work, and Leave clears locally
with truthful peer-cleanup messaging. Start without a pregranted site: the popup explains
and requests first-site access before mounting. Automatic tab following and edge placement
arrive in US3/US4. First-pixel SC-001 also needs US2.

### Tests

- [X] T019 [P] [US1] Define contract checks for both manual handoffs, transcript/pin binding, one-answer selection, cancellation, exact reimport, invalid/oversized paste accounting and pending native failure in `tests/contract/pairing.test.ts`, using the foundation adapters.

- [X] T020 [P] [US1] Define clean-install popup/current-page acceptance in `tests/e2e/pairing.spec.ts`: explicit first-site request and denial without automatic reprompt, no solo access, waiting/consent/copy states, third/self participant rejection and truthful Leave behavior; do not pregrant the site in the primary happy-path fixture.

### Implementation

- [X] T021 [P] [US1] Implement serialized invitation creation/selection and pending-import idempotency in `src/offscreen/invitations.ts`; bind exact offer bytes and the chosen reply before releasing state, with no repeated RTC work or deadline renewal on reimport. Model: [data-model.md: Invitation.invitationId, Invitation.sessionId, Invitation.ownerInstallationId, Invitation.ownerParticipantId, Invitation.createdAt, Invitation.expiresAt, Invitation.monotonicDeadline, Invitation.offerChallenge, Invitation.offerDigest, Invitation.pendingConnectionIdentity, Invitation.state, Invitation.acceptedBundleDigest, Invitation.pendingReply](data-model.md#task-field-index).

- [X] T022 [P] [US1] Implement atomic rolling admission and invalid-import accounting in `src/identity/local-admission.ts`, including the count-only oversized-paste route, restart continuity and bounded clock-discontinuity fallback without affecting an established pair. Model: [data-model.md: LocalAdmission.generationStarts, LocalAdmission.invalidImports, LocalAdmission.lastSeenClock, LocalAdmission.clockAnchor, LocalAdmission.fallbackDeadline](data-model.md#task-field-index).

- [X] T023 [P] [US1] Implement bounded non-secret consumed/cancelled replay markers and capacity behavior in `src/identity/replay-markers.ts`; never evict a still-needed marker or restore missing membership from a copied code. Model: [data-model.md: ReplayMarker.invitationId, ReplayMarker.sessionId, ReplayMarker.createdAt, ReplayMarker.rejectUntil](data-model.md#task-field-index).

- [X] T024 [P] [US1] Implement the singleton WEB_RTC offscreen lifecycle and native complete non-trickle RTC adapter in `src/background/offscreen-owner.ts` and `src/offscreen/rtc-adapter.ts`; use only the fixed STUN endpoint, one reliable ordered channel, bounded gathering and no application signaling/fallback endpoint.

- [X] T025 [US1] Implement initial pairing, native key proof, hello/blank summary/snapshot/applied/ready exchange and atomic establishment in `src/offscreen/pairing.ts` and `src/protocol/handshake.ts`; channel-open or STUN success alone cannot enable input. Model: [data-model.md: Session.sessionId, Session.ownerParticipantId, Session.guestParticipantId, Session.ownerInstallationId, Session.guestInstallationId, Session.role, Session.localFingerprint, Session.peerFingerprint, Session.established, Session.issuedGeneration, Session.lastAuthenticatedGeneration, Session.lastMutualContactWallTime, Session.recoveryExpiresAt, Session.lastSeenWallTime, Session.nextLocalCounter, Session.committed, Session.prepared](data-model.md#task-field-index).

- [X] T026 [US1] Implement idempotent Cancel/Leave and current-session-only purge in `src/offscreen/lifecycle.ts`; clear session/key/code/volatile state atomically as applicable, retain only allowed non-session metadata/replay markers and never claim an unreachable peer already deleted its copy.

- [X] T027 [US1] Implement first-site grant/removal in `src/background/site-access.ts` and `src/popup/site-access.ts`, then the minimum secure current-page mount/bootstrap and issuance-bound lease renewal/revocation in `src/background/view-leases.ts`, `src/content/bootstrap.ts` and `src/overlay/bootstrap.ts`; bind site.requestAccess to the explicit popup/native host request, preserve RTC on denied/revoked access, and authorize the exact child before state release. Model: [data-model.md: OverlayView.mountCapability, OverlayView.mountDeadline, OverlayView.parentDocumentId, OverlayView.tabId, OverlayView.frameId, OverlayView.documentId, OverlayView.leaseId, OverlayView.leaseDeadline, OverlayView.active](data-model.md#task-field-index).

- [X] T028 [P] [US1] Implement first-site access explanation/action, consent, generate/paste/copy, separate human waiting, admission countdowns and fixed errors in `src/popup/main.ts` and `src/popup/copy.ts`, integrating T027's permission module; oversized raw/escaped input uses the count-only route and never enters logs or the page.

- [X] T029 [P] [US1] Implement the initial blank canvas, text readiness/status and accessible Leave control in `src/overlay/main.ts`, `src/overlay/render.ts` and `src/overlay/status.ts`; consume typed output only, and gate the drawing surface on peer proof plus the current lease.

- [X] T030 [US1] Wire initial worker/coordinator/overlay and site.requestAccess handlers in `src/background/main.ts` and `src/offscreen/main.ts`, run T019/T020 from a clean profile, and record initial grant/pairing/Leave outcomes in `docs/evidence/us1.md`; no P2 task may be needed for first-site consent.

**Checkpoint**: US1's pairing/blank-state/Leave scenarios pass without a server or a
separate human identity ceremony. This is a technical pairing increment, not yet the
smallest useful shared-drawing product.

## Phase 4: US2 — Draw Together on One Pixel Canvas (Priority: P1)

**Goal**: Both participants paint one convergent canvas with local palette choice and
truthful pending/confirmed feedback, while invalid or disconnected input stays locked.

**Independent test**: With a selected ready peer fixture or US1 connection, draw from
both sides on same/different cells and compare committed grids; repeat deliveries and
cut each transaction stage. The peer may affect only valid pixels/current-session state.
No tab-following or drag implementation is required to exercise this story.

### Tests

- [X] T031 [P] [US2] Define deterministic transaction-cut and ordering tests in `tests/unit/commit.test.ts`, covering actor attribution, same-cell conflicts, durable prepare/commit cuts, expected replica lag, altered operation repeats and no duplicate effects.

- [X] T032 [P] [US2] Define two-native-peer canvas contract checks in `tests/contract/canvas.test.ts` for every transaction stage/correlation, numbered repeats, stale operation counters, outgoing backpressure and conforming-peer convergence.

- [X] T033 [P] [US2] Define canvas/palette/pending-delivery browser acceptance in `tests/e2e/drawing.spec.ts`, including each color through the real preferences.commit route, persisted local selection after frame reload, continuous strokes, scaling, pointer loss and locked controls; exercise this before P2 movement exists.

### Implementation

- [X] T034 [US2] Implement atomic local operation-counter reservation and operation identity/digest construction in `src/identity/operations.ts`; deduplicate local draw intents before reservation and retain durable identity across connection generations. Model: [data-model.md: PixelOperation.actorId, PixelOperation.counter, PixelOperation.operationId, PixelOperation.operationDigest, PixelOperation.cells, Session.nextLocalCounter](data-model.md#task-field-index).

- [X] T035 [P] [US2] Implement fixed-owner proposal sequencing, validated preparation and durable commit decisions in `src/protocol/sequencer.ts`, with exact base/state/watermark recomputation and retained no-effect operation retry handling. Model: [data-model.md: PreparedSnapshot.baseRevision, PreparedSnapshot.baseHash, PreparedSnapshot.revision, PreparedSnapshot.hash, PreparedSnapshot.operation, PreparedSnapshot.grid, PreparedSnapshot.ownerWatermark, PreparedSnapshot.guestWatermark](data-model.md#task-field-index).

- [X] T036 [P] [US2] Implement the guest prepare/commit validator and persistence acknowledgments in `src/protocol/follower.ts`; guest-attributed work must match its own outstanding proposal, and remote claims cannot invent an owner commit.

- [X] T037 [US2] Implement bounded stroke coalescing, admission, outgoing queues and channel backpressure in `src/offscreen/send-queue.ts`; preserve operation order, distinguish local pause from incoming violations and clear unsent work on lock/disconnection. Model: [data-model.md: VolatileInput.cells, VolatileInput.pendingProposal, VolatileInput.preparedRevision](data-model.md#task-field-index).

- [X] T038 [P] [US2] Implement the single sender-restricted preferences.commit handler in `src/background/preference-commands.ts` over T014 persistence, plus palette and interpolated input in `src/overlay/palette.ts` and `src/overlay/input.ts`; enforce the exact position/color/both sender union, local readiness/provenance and lease, and wire real palette writes before drawing. Model: [data-model.md: Preferences.position, Preferences.color](data-model.md#task-field-index).

- [X] T039 [P] [US2] Extend confirmed/pending rendering and typed snapshot/diff reconciliation in `src/overlay/render.ts` and `src/overlay/pending.ts`; never label preview as confirmed, and request fresh state on a base/session/generation mismatch.

- [X] T040 [US2] Wire preference and transaction handlers in `src/background/main.ts`, `src/offscreen/canvas.ts` and `src/offscreen/main.ts`, run T031–T033, and record persisted palette choice, convergence and pending delivery in `docs/evidence/us2.md`; no later movement task may be needed to select a color.

**Checkpoint**: SC-003/004 core drawing and pending-delivery behavior pass for conforming
peers; containment remains required for adversarial peers. Recovery of interrupted durable
state is completed next in US5.

## Phase 5: US5 — Understand and Recover from Disconnection (Priority: P1)

**Goal**: Lock on stale/lost readiness, restore confirmed work with original key continuity,
bound automatic work, and require explicit Retry after an incoming protocol violation.

**Independent test**: Seed a valid committed/prepared session or use US1/US2, interrupt
each transaction stage, expire/suspend proof, restart contexts and exchange manual resume
codes. Restored state must match before input unlocks; expired/missing identity stays
locked. Test challenge issuance and delayed response separately as SC-007 requires.

### Tests

- [X] T041 [P] [US5] Define `tests/unit/recovery.test.ts` for quiescent same-channel continuity without another handshake, post-entry challenge freshness, preserved message numbers, pending-transaction fallback to manual generation, final-ack loss, owner authority, mismatch and operation retries across generations.

- [X] T042 [P] [US5] Define persistent-identity/restart/expiry contract checks in `tests/contract/session-recovery.test.ts`, including missing/corrupt/expired certificate/state, provisional guest generation, rollback and old-code rejection.

- [X] T043 [P] [US5] Define `tests/e2e/recovery.spec.ts` for repeated idle same-channel recovery with no second hello/snapshot/ready, delayed pre-lock proofs, suspension, valid transaction races, manual replacement for interrupted work, no offline strokes and explicit Retry after actual protocol violations.

### Implementation

- [X] T044 [P] [US5] Implement replacement-generation committed/prepared reconciliation and owner-authorized snapshot restoration in `src/protocol/recovery.ts`; preserve durable commits after ack loss, reject invented/future history and disclose discarded work. Keep this full sync separate from the surviving-channel continuity path.

- [X] T045 [US5] Implement complete manual resume offer/reply exchange in `src/offscreen/resume.ts`, reusing original keys/pins and atomically fencing issued/authenticated generations before restored applied/ready proof; pasted metadata never advances authority.

- [X] T046 [US5] Implement the quiescent surviving-channel gate and bounded cancellation owner in `src/offscreen/reconnect.ts`; require intact handshake/state/sequence and a challenge issued during recovery, never resend handshake messages, and close/offer manual replacement for unresolved work, a valid lock-boundary transaction, lost continuity or timeout. Do not renew retention from pre-lock proofs; actual protocol errors suppress automatic recovery.

- [X] T047 [P] [US5] Implement atomic session/key retention renewal and deadline/rollback cleanup in `src/identity/expiry.ts`; purge unsafe/expired state before UI hydration and never renew retention from a code, duplicate, Retry or stale proof.

- [X] T048 [P] [US5] Implement complete persisted-record validation and fail-closed hydration in `src/identity/session-record.ts`; reject mismatched membership, keys, counters, committed/prepared history or expiry without silent identity rotation.

- [X] T049 [P] [US5] Implement explicit recovery/Retry/Leave/fresh-pairing UI and discarded-work explanations in `src/popup/recovery.ts` and `src/overlay/status.ts`, driven by fixed typed states rather than remote text; derive the local SessionStatus.recoveryRole control choice from the validated retained record, as defined in data-model.md#task-field-index.

- [X] T050 [P] [US5] Implement terminal incoming schema/role/phase/size/rate/queue violation handling in `src/offscreen/protocol-errors.ts`; close/lock immediately without response amplification, keep only permitted recovery state and require a new explicit Retry without extending its deadline.

- [X] T051 [US5] Integrate both recovery paths and cleanup in `src/offscreen/coordinator.ts`, run T041–T043, and record same-channel continuity, manual reconciliation and issuance-based deadlines in `docs/evidence/us5.md`; demonstrate the current-page MVP from clean installation through palette selection without T057/T065.

**Checkpoint**: SC-007/008 and applicable deletion/failure criteria pass, including
final-ack loss and explicit-Retry-only protocol errors. Quiescent same-channel recovery
preserves handshake provenance/numbering without a second sync; unresolved transactions
use the original keys and a new manually negotiated generation for full reconciliation.
First-site permission and real palette writes already work before the following P2 phases.

## Phase 6: US3 — Keep the Canvas Nearby Across Tabs (Priority: P2)

**Goal**: One active authorized overlay follows the focused supported normal tab without
changing peer membership or confirmed work, with clear missing-site-access status.

**Independent test**: Use a live session fixture or US1/US2/US5, switch/reload/navigate
tabs and normal windows, restart the worker and revoke/restore site access. Only the
current granted view can edit; the offscreen connection survives view changes. Fresh
hydration/lease/readiness precede input on return.

### Tests

- [X] T052 [P] [US3] Define multi-window/tab/navigation/reload continuity checks in `tests/e2e/tab-continuity.spec.ts`, including stale-view denial, returning-state refresh and worker restart while RTC survives.

- [X] T053 [P] [US3] Define site-denial/revocation/regrant checks in `tests/e2e/site-access.spec.ts`, asserting independent popup site/peer status, no repeated prompt and a fresh authorized view before editing.

- [X] T054 [P] [US3] Define sender/capability/channel authority attacks in `tests/integration/runtime-authority.test.ts` and `tests/e2e/hostile-page.spec.ts`, including unbound frame slot exhaustion, forged sender claims, replayed mount/renew results and peer/offscreen preference requests.

### Implementation

- [X] T055 [US3] Implement focused-normal-window/current-tab/document authority tracking in `src/background/active-view.ts`; retire the previous view on focus/navigation/document changes while keeping the same offscreen session.

- [X] T056 [P] [US3] Extend T027's existing single lease authority to focused-tab/document renewal, revocation and stale-child denial in `src/background/view-leases.ts`; bound deadlines to issuance and remove only the retained overlay on revocation.

- [X] T057 [P] [US3] Extend T027's existing `src/background/site-access.ts` and `src/popup/site-access.ts` for focused-tab/document changes and live revocation/regrant, preserving RTC/confirmed work; reuse the existing native current-site requester rather than introducing the MVP's first permission flow here.

- [X] T058 [P] [US3] Implement worker/coordinator Port rebinding and unknown-outcome reconciliation in `src/background/coordinator-link.ts`; invalidate old channel IDs/leases and never create another participant or silently repeat an uncertain intent.

- [X] T059 [US3] Implement destination-specific state hydration in `src/background/view-state.ts` and refresh handling in `src/overlay/bootstrap.ts`; worker-owned preferences/permission/lease authority cannot be replaced by coordinator output, popup gets no pixels and shell gets only allowed placement/revocation events.

- [X] T060 [US3] Wire tab-following injection/removal into `src/background/main.ts`, replace the earlier current-page-only mount routing, run T052–T054, and record tab-return timing and permission/authority observations in `docs/evidence/us3.md` against SC-005.

**Checkpoint**: SC-005 passes and the accepted denied/revoked-permission flow preserves
the session. No browsing metadata, codes or canvas buffers are exposed to the shell/page.

## Phase 7: US4 — Move the Canvas Without Moving the Drawing (Priority: P2)

**Goal**: Local edge dragging, fixed viewport position, clamping and compact controls
coexist with browsing without changing pixels or the partner's placement.

**Independent test**: Mount an authorized view fixture or the integrated extension,
drag each edge, release outside, scroll, zoom and resize. Check pixel contents, page
sentinels, control reachability and unchanged partner preferences. Use the same sender/
preference rules when disconnected; palette changes remain locked when required.

### Tests

- [X] T061 [P] [US4] Define edge-drag/scroll/zoom/resize/compact-mode browser checks in `tests/e2e/placement.spec.ts`, including transformed page roots, release outside, no click-through/painting and unchanged peer placement.

- [X] T062 [P] [US4] Define normalized-position/clamping/local-only preference checks in `tests/unit/placement.test.ts`, including out-of-bounds saved positions, viewport changes and sender-specific position/color permissions.

### Implementation

- [X] T063 [P] [US4] Implement the retained non-modal top-layer fixed shell and four local drag handles in `src/content/shell.ts` and `src/content/shell.css`; stop capture on release/cancel/blur and touch no unrelated page elements.

- [X] T064 [P] [US4] Implement viewport normalization, clamping and drag/zoom/resize placement calculations in `src/content/placement.ts`, using the canonical local position model rather than page scroll coordinates.

- [X] T065 [US4] Wire local movement intents in `src/overlay/movement.ts` and `src/content/shell.ts` through T038's existing preferences.commit handler; keep one write route, enforce shell-position-only provenance, and route view.place from local storage without introducing a second handler.

- [X] T066 [US4] Implement responsive compact status/reopen controls inside the authorized frame in `src/overlay/compact.ts` and `src/overlay/styles.css`; shell sizing uses local viewport data, without a new host-page bridge or peer-derived placement.

- [X] T067 [US4] Integrate shell/bootstrap placement in `src/content/main.ts`, run T061/T062, and record measured scroll drift, reachability and local-preference independence in `docs/evidence/us4.md` against SC-006/012.

**Checkpoint**: SC-006 and applicable SC-012 controls pass. All five user stories are
implemented; cross-cutting release evidence remains below.

## Phase 8: Polish and Cross-Cutting Acceptance

**Purpose**: Verify the integrated security boundary, privacy, accessibility, performance,
packaging and real direct-path behavior. Reuse earlier tests rather than duplicate their
implementation details. Independent suites use separate profiles/fixtures; T072 timing
measurements run after them without contention.

- [X] T068 [P] Run the connected-attacker containment matrix against both roles in `tests/contract/connected-attacker.test.ts` and `tests/e2e/containment.spec.ts`, asserting unchanged page/browser/preferences/permissions/clipboard/unrelated storage plus bounded processing and explicit-Retry behavior.

- [X] T069 [P] Add and run production bundle/resource/network-policy auditing in `scripts/audit-extension.mjs` and `tests/contract/network-policy.test.ts`; verify the fixed discovery endpoint, no hidden server/relay/fetch/WebSocket/remote-code/React runtime, no test-only harness/bridge and no sensitive diagnostics.

- [ ] T070 [P] Run accessible non-drawing control checks in `tests/e2e/accessibility.spec.ts` and record actual first-time pairing/first-pixel and status-comprehension observations in `docs/evidence/usability.md` for SC-001/011/012; leave missing human observations explicitly pending rather than fabricating a pass.

- [X] T071 [P] Run full deletion/retention/logging/fault acceptance in `tests/integration/privacy-lifecycle.test.ts` and `docs/evidence/privacy.md`; inspect JSON/IndexedDB before hydration, verify marker/admission exceptions and external-copy disclosures, and record no real drawings/codes/addresses.

- [X] T072 Implement and run controlled acceptance measurements in `tests/e2e/performance.spec.ts` and `docs/evidence/performance.md` for SC-002–SC-008, including required trial counts, latency envelope, simultaneous drawings and view-return timing; isolate timing runs from competing browser tests.

- [X] T073 Add the reproducible build/unit/contract/browser validation pipeline in `.github/workflows/ci.yml`, retaining only sanitized reports; run the documented quickstart commands and keep real-network/manual acceptance separate from deterministic CI.

- [ ] T074 Complete the two-physical-computer direct-path, actual retention-expiry and network-flow/permission review evidence in `docs/evidence/release.md`, and document installation/usage in `README.md` using quickstart.md; mark release evidence passed only after actual observations. Constitution v3.0.0 permits the recorded AI network/security review without human sign-off; the physical-path observation remains pending.

**Checkpoint**: The documented acceptance evidence is real and reproducible. Missing
external-network or human-usability observations remain explicitly pending
with the corresponding task unchecked; continue unaffected work without inventing a pass.

## Dependencies and Execution Order

### User Story Completion Graph

```mermaid
flowchart TD
  S["Setup: T001–T005"] --> F["Foundation: T006–T018"]
  F --> U1["US1 P1: manual pairing"]
  U1 --> U2["US2 P1: shared drawing"]
  U2 --> U5["US5 P1: recovery and truthful failures"]
  U5 --> U3["US3 P2: tab continuity"]
  U3 --> U4["US4 P2: local placement"]
  U4 --> A["Cross-cutting acceptance: T068–T074"]
```

The graph is the default integrated completion order, not a claim that all stories can
be completed without their prerequisites. US2/US5 can be validated with protocol/session
fixtures; US3/US4 can be validated with authorized-view fixtures. This keeps tests focused
without requiring a later story to make an earlier story's acceptance possible. The
minimum current-page grant/mount is deliberately in US1 and the preference-write handler
in US2. US3 extends authority across tabs and US4 adds movement through the existing
handler, so neither basic permission consent nor palette choice depends on a later P2 story.

### Exact Task Prerequisites

All listed prerequisites are completion dependencies; earlier phase gates are transitive.
The table is normative for scheduling. Shared-file edits and integration tasks are serial.

| Task | Must complete first |
| --- | --- |
| T001 | None |
| T002 | T001 |
| T003 | T001 |
| T004 | T001 |
| T005 | T002, T003, T004 |
| T006 | T005 |
| T007 | T006 |
| T008 | T006 |
| T009 | T006 |
| T010 | T006 |
| T011 | T008, T009 |
| T012 | T006 |
| T013 | T006 |
| T014 | T007, T009 |
| T015 | T009, T011, T014 |
| T016 | T007, T008, T012, T013, T015 |
| T017 | T007, T008, T009, T010, T011, T012, T013, T014, T015, T016 |
| T018 | T007, T017 |
| T019 | T018 |
| T020 | T018 |
| T021 | T019, T020 |
| T022 | T019, T020 |
| T023 | T019, T020 |
| T024 | T019, T020 |
| T025 | T021, T022, T023, T024 |
| T026 | T025 |
| T027 | T026 |
| T028 | T027 |
| T029 | T027 |
| T030 | T028, T029 |
| T031 | T030 |
| T032 | T030 |
| T033 | T030 |
| T034 | T031, T032, T033 |
| T035 | T034 |
| T036 | T034 |
| T037 | T035, T036 |
| T038 | T037 |
| T039 | T037 |
| T040 | T038, T039 |
| T041 | T040 |
| T042 | T040 |
| T043 | T040 |
| T044 | T041, T042, T043 |
| T045 | T044 |
| T046 | T045 |
| T047 | T041, T042, T043 |
| T048 | T041, T042, T043 |
| T049 | T046, T047, T048 |
| T050 | T046, T047, T048 |
| T051 | T044, T045, T046, T047, T048, T049, T050 |
| T052 | T051 |
| T053 | T051 |
| T054 | T051 |
| T055 | T052, T053, T054 |
| T056 | T055 |
| T057 | T055 |
| T058 | T055 |
| T059 | T056, T057, T058 |
| T060 | T059 |
| T061 | T060 |
| T062 | T060 |
| T063 | T061, T062 |
| T064 | T061, T062 |
| T065 | T038, T063, T064 |
| T066 | T065 |
| T067 | T066 |
| T068 | T067 |
| T069 | T067 |
| T070 | T067 |
| T071 | T067 |
| T072 | T068, T069, T070, T071 |
| T073 | T072 |
| T074 | T073 |

### Parallel Execution Examples

| Story / stage | Ready condition | Independent tasks / outputs |
| --- | --- | --- |
| Setup | T001 complete | T002 bundler, T003 manifest/entries, T004 test harness |
| Foundation | T006 complete | T007 database, T008 peer validator, T009 runtime validator, T010 manual codec, T012 grid/digests, T013 clocks/readiness |
| US1 | T018 complete | T019 contract cases and T020 browser cases |
| US1 | T019/T020 complete | T021 invitations, T022 admission, T023 replay markers, T024 RTC/offscreen adapter |
| US1 | T027 complete | T028 popup and T029 initial view |
| US2 | T030 complete | T031 transaction cases, T032 RTC cases, T033 browser cases |
| US2 | T034 complete | T035 sequencer and T036 follower |
| US2 | T037 complete | T038 input/palette and T039 pending rendering |
| US5 | T040 complete | T041 reconciliation cases, T042 persistence cases, T043 browser interruption cases |
| US5 | T041–T043 complete | T044 reconciliation, T047 expiry, T048 record validation |
| US5 | T046–T048 complete | T049 recovery UI and T050 protocol-error handling |
| US3 | T051 complete | T052 continuity, T053 permission cases, T054 authority attacks |
| US3 | T055 complete | T056 leases, T057 site access, T058 coordinator link |
| US4 | T060 complete | T061 browser placement and T062 unit placement cases |
| US4 | T061/T062 complete | T063 shell and T064 placement calculation |
| Final acceptance | T067 complete | T068 containment, T069 network/bundle audit, T070 accessibility/usability, T071 privacy; unique output files/profiles |

These are implementation scheduling examples, not instructions to create new chats or
spawn agents automatically. After a parallel batch, join all prerequisites before the
dependent integration task; do not concurrently edit a shared entrypoint or run latency
measurements against competing browser workloads.

## Requirement and Contract Coverage

| Requirement / contract | Implementing tasks and acceptance evidence |
| --- | --- |
| FR-001–FR-005; manual exchange and selected-pair admission | T018–T030; T019/T020; recovery-specific cases T041–T051 |
| FR-006–FR-010; grid, palette, drawing, pending delivery | T012, T027/T029, T031–T040 (T038 owns palette preference writes); T071/T072 acceptance |
| FR-011–FR-013; placement and local preference authority | T014, T061–T067; T054/T068 adversarial authority |
| FR-014–FR-017; focused view, page isolation, permission changes | T027, T052–T060, T063–T067; T054/T068 |
| FR-018–FR-023; truthful phases, readiness, work bounds and recovery | T013/T025/T028/T029, T041–T051; T043/T072 |
| FR-024–FR-028; containment, disclosure, native transport and deletion | T008–T018, T024–T026, T041–T051, T054, T068/T069/T071/T074 |
| FR-029–FR-030; accessible controls and explicit least-permission flow | T027/T028 first-site access; T029/T038/T049/T057/T066; T070 |
| FR-031; transcript binding and rolling local admission | T010/T021/T022/T025; T019 and T071 |
| Peer exact schemas / numbering / durable transactions | T008/T011/T012/T016, T025, T031–T040, T044/T050, T068 |
| Runtime exact schemas / bootstrap / sender permissions | T009/T011/T015/T016, T027 first-site access, T038 preference handler, T054–T059, T065/T068 |
| Data model constrained fields | Explicit implementing-task citations cover every address in the task field index; no test-only citation substitutes for implementation. |

| Success criterion | Responsible acceptance tasks |
| --- | --- |
| SC-001 | T019/T020 initial flow; T070 actual first-time handoffs and first-pixel observations after US2 |
| SC-002 | T017/T020/T043; T072 required no-input trials |
| SC-003, SC-004 | T031–T033/T040; T072 controlled latency/convergence trials |
| SC-005 | T052/T060; T072 required tab-return trials |
| SC-006 | T061/T067; T072 scroll/placement measurements |
| SC-007, SC-008 | T041–T043/T051; T072 timed interruption/resume trials |
| SC-009 | T054/T068 connected-attacker matrix for both roles |
| SC-010 | T026/T047/T048/T069/T071/T074 storage/network/real-expiry evidence |
| SC-011, SC-012 | T028/T038/T049/T061/T066; T070 observed comprehension and keyboard checks |

## Implementation Strategy

### MVP and Incremental Delivery

1. Complete Setup and Foundation. Validate native certificate persistence before building
   a recovery flow that assumes it works.
2. Complete US1 as an independently demonstrable technical pairing increment.
3. Complete US2 to obtain the first useful shared drawing on a granted current page.
4. Complete US5 before treating that drawing increment as the recommended MVP: it must
   retain truthful locking, bounded failures and safe confirmed-work recovery.
5. Complete US3 and US4 for the full requested tab-following, locally movable extension.
6. Complete integrated acceptance and actual release evidence before merge/release.
   There is no hosted component to deploy.

**Recommended MVP**: Setup + Foundation + US1 + US2 + US5 (T001–T051), with the minimum
authorized current-page view, including first-site consent and real persisted palette
selection. T057/T065 extend existing handlers and are not hidden MVP prerequisites.
US1 alone is a valid pairing milestone but does not deliver
the user's shared-drawing goal. Minimal/readiness/Leave/containment obligations are never
optional even at an intermediate checkpoint.

### Completion Discipline

Use the exact schemas and field citations as the implementation source of truth. If a
contradiction appears, reconcile the affected design documents and re-run the alignment
gate before completing affected tasks. Keep commits in English and commit completed
logical changes as already authorized. Only mark a task checked after its described code,
checks and actual evidence exist; distinguish test definitions from executed outcomes.
Task generation does not change reviewer-owned checklist markers or authorize publishing.

## Backlog Summary

| Phase / story | Tasks |
| --- | ---: |
| Setup | 5 |
| Foundation | 13 |
| US1 — Pairing | 12 |
| US2 — Drawing | 10 |
| US5 — Recovery | 11 |
| US3 — Tab continuity | 9 |
| US4 — Placement | 7 |
| Cross-cutting acceptance | 7 |
| **Total** | **74** |

**Parallel opportunities**: 46 tasks carry `[P]`, subject to their exact prerequisites.
All 74 tasks use a checkbox, sequential ID, applicable story label and explicit
repository file paths. All 124 indexed constrained field addresses have resolving citations
in implementing tasks. No application test or implementation task has been run by this
generation command.


## Phase 9: Convergence

**Assessed**: 2026-11-29. Outcome: `tasks_appended`. Intent sources are spec.md,
plan.md and every existing task, governed by constitution v2.0.0. Existing task text,
order, IDs and checkbox claims above are preserved; a checked predecessor does not
close a corrective task below. No application code was changed by this assessment.

**Inventory**: 31 functional requirements; 10 success criteria with buildable obligations
(SC-002–SC-010 and SC-012); 32 user-story acceptance scenarios; 10 edge-case groups;
18 grouped technical decisions; 5 constitutional principles; all 74 existing tasks.
All 103 explicitly referenced implementation/test/tooling paths exist. SC-001/SC-011
human observations and the physical-network gate remain pending under T070/T074; they
are not duplicated as new product implementation work here. At assessment time v2.0.0
also required human security review; v3.0.0 subsequently removed that qualification,
and the completed AI review is recorded in docs/evidence/release.md.

**Findings**: 7 actionable gaps: 4 partial, 3 contradicts; 4 CRITICAL, 3 HIGH;
0 missing, 0 unrequested. CRITICAL denotes a violated constitutional MUST under the
convergence severity rule. Evidence below combines current-source inspection with
synthetic in-memory probes of the actual modules; these are not physical-network or
native-pointer acceptance observations. No codes, addresses or real drawings were used.

- [X] T075 CRITICAL [F1] Clear extension-managed incoming and outgoing connection material in `src/popup/main.ts` on actual local/peer Leave, exchange cancellation and associated expiry transitions, per FR-028, US1/AC6, plan: Storage and Leaving, Constitution IV and T026/T028/T071 (contradicts). Evidence: `clearCode()` clears only `outgoing`; Leave/Cancel call it without clearing `incoming`, and a terminal Not connected state retains pasted input. Add regression coverage in `tests/e2e/pairing.spec.ts` and `tests/e2e/recovery.spec.ts` for unsent pasted material, local and notified Leave, cancellation, expiry and late results. Preserve new input during ordinary idle polling and keep external clipboard/chat copies outside deletion claims.

- [X] T076 CRITICAL [F2] Complete the pre-pairing disclosure in `src/popup/index.html` per FR-026, plan: Storage and Leaving, Constitution IV and T028 (partial). Evidence: How sharing works describes peer/STUN address visibility and unverified identity, but does not explain that copied connection messages can contain addresses and temporary ICE credentials or that substituted messages can select a different peer. Add explicit English copy available before consent and assert it in `tests/e2e/pairing.spec.ts`; retain user-chosen exchange without adding accounts, private-channel enforcement or human-identity verification.

- [X] T077 CRITICAL [F3] Reconcile canceled unsent preview cells separately from admitted/in-flight drawing in `src/overlay/input.ts` and `src/overlay/pending.ts` per FR-009/FR-017, US2/AC5, US5/AC4, Constitution II and T033/T038/T039 (contradicts). Evidence: `end(true)` clears queued cells but leaves their preview; `observe()` can then label that preview All changes confirmed after an unrelated revision. A source-module probe canceled one cell before the flush: zero sends, one retained preview, then false confirmation on a peer-only revision. Add deterministic coverage and native browser cases in `tests/e2e/drawing.spec.ts` for blur/pointer cancellation before the first flush, cancellation with sent work, later peer edits and the next gesture. Clear/disclose discarded input without reporting its delivery or losing the accurate status of admitted work.

- [X] T078 CRITICAL [F4] Give connection-state alerts and local action errors explicit separate lifetimes in `src/popup/main.ts` per FR-018/FR-023, US5/AC3, Constitution II and T028/T049 (contradicts). Evidence: `apply()` shows a non-null `status.error` but never retires that state-derived alert when newer authoritative state clears it; an actual-module probe displayed Connected with the obsolete protocol-error text Drawing is locked. Add regression coverage in `tests/e2e/recovery.spec.ts` for updates initiated from another local control/view and successful recovery/Leave. Clear obsolete connection errors while keeping a newly rejected local input's actionable error readable across ordinary refreshes.

- [X] T079 HIGH [F5] Reserve Leave capacity throughout `src/background/runtime-router.ts`, `src/offscreen/runtime-endpoint.ts` and `src/protocol/runtime-client.ts`, per FR-005/FR-020, US1/AC6 and T011/T015/T026 (partial). Evidence: per-client windows reserve a Leave slot, but the worker's shared coordinator command map admits 16 ordinary requests and returns BUSY for Leave at capacity. A two-popup source-module probe filled all 16 slots and Leave was not forwarded. Add multi-channel saturation coverage in `tests/integration/runtime-authority.test.ts`, including the coordinator's receive window, so ordinary work cannot exhaust the control slot or close the bridge ahead of Leave. Verify prompt cancellation/cleanup, bounded queues and unchanged unrelated state.

- [X] T080 HIGH [F6] Interpolate the final in-bounds part of a stroke before ending capture when its next sample lies outside the canvas, in `src/overlay/input.ts`, per FR-007/FR-010, US2/AC2 and T033/T038 (partial). Evidence: the pointermove handler returns on `point() === null` before interpolating; a synthetic actual-handler probe from cell x=32 to beyond the right edge submitted only the initial cell instead of all 32 crossed in-bounds cells. Add fast exits through all edges and diagonal exits to `tests/e2e/drawing.spec.ts`; clip to valid cells, never paint outside, and preserve the rule that re-entry while held does not restart the ended gesture.

- [X] T081 HIGH [F7] Preflight escaped manual-code envelope size in `src/popup/main.ts` and validate local request admission before consuming its wire number in `src/protocol/runtime-client.ts`, per FR-021/FR-027/FR-031, plan: Exact Schemas and Repeat Handling and T009/T011/T028 (partial). Evidence: popup paste/input handlers check raw UTF-8 only; 60 KiB of quote characters fit the 96 KiB raw cap but exceed the 100 KiB escaped runtime cap. `request()` consumes the next number before validation fails; an actual-client probe transmitted numbers 1 and 3. Route oversized escaped input through the existing count-only rejection command, keep invalid-import accounting/cooldowns accurate, and add regression coverage in `tests/unit/message-window.test.ts` and `tests/e2e/pairing.spec.ts` for quotes, backslashes/control characters and a subsequent valid request without reopening the popup or disconnecting the peer.

**Execution**: Complete constitutional corrections first. T075/T076/T078/T081 share
popup files and must be implemented serially; T077/T080 share input/gesture handling
and must also be serialized. T079 changes the runtime capacity boundary and requires
its multi-channel checks before integrated validation. Re-run the affected suites,
production audits and the functional pipeline, then run controlled measurements alone
if runtime/input behavior changes. Keep T070/T074 pending until their actual observations
exist; correcting these buildable gaps does not supply those observations.
