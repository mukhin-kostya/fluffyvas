# Server Connection Implementation Evidence

## Scope and current status

The WSS migration is in progress. T001–T015 cover workspace setup and the shared,
transport, storage and migration foundation. Room admission, paired presence, drawing,
worker/UI integration and release acceptance are not complete at this checkpoint.
The existing WebRTC product has not yet been replaced by a releasable WSS build.

The owner confirmed that no public host is available. No hosting, domain, certificate
installation or paid resources have been provisioned. Public-origin/network/usability
observations remain unperformed and their tasks must remain open.

## Foundation verification — 2026-11-29

Source: base commit `9392abb` plus the staged source patch included with this record.
SHA-256 of `git diff --cached --binary -- src shared server scripts tests playwright.config.ts`:
`aa3f06f73b86dff63a213a866fc0cdcd459620d5de0b4978e186367712d6b3d1`.
The patch checksum excludes this evidence and task/document bookkeeping.

Runtime: project-pinned Node 26.13.1; desktop macOS with isolated Chromium profiles.
Linux deployment and a public trusted TLS endpoint have not been exercised.

| Check | Actual result |
| --- | --- |
| Four isolated TypeScript configurations | Passed: extension, tests, shared and service |
| Unit runner | 61 passed, including 10 new schema/runtime/hash/window checks and legacy regressions |
| Service runner | 15 passed against native SQLite, real subprocess crash and real loopback TLS/WSS |
| Chromium room migration contract | 5 passed using native IndexedDB and a native RTCCertificate |
| Legacy fixture provenance/build | Pinned revision/tree checked and actual legacy build succeeded |
| Private extension build | Passed; fixture/harness remain outside production output |
| Whitespace/error checks | `git diff --check` passed |

The Node and Chromium tests use synthetic state and disposable directories/profiles.
Local TLS clients explicitly trust only their disposable test certificate and retain
hostname verification. A wrong hostname is rejected; no certificate bypass is used.
These tests do not establish public PKI, physical two-network behavior or user outcomes.
The existing unit regressions are not relabelled as WSS story acceptance.

## Foundation AI review

Reviewed scope: `shared/`, `server/src/` foundation, v2 runtime additions, private journal
migration and their new fixtures/tests, at the source patch identified above.

- Wire/local registries have exact fields and bounded traversal before hashing/dispatch.
  Duplicate JSON keys, unsafe integer tokens, accessors, cycles, unknown commands and
  noncanonical capability encodings are rejected. Maximum current snapshot shapes fit.
- Generation is included in grant MAC input and checked against fresh process state.
  Empty-store process restart cannot validate the old generation; a detected same-process
  clock regression latches even with no rooms. Full room-end/GC replay integration is
  still required by T016 after admission is implemented.
- SQLite uses fixed SQL and bound values, checked DELETE/EXTRA/secure-delete settings,
  private files and synchronous transactions. Real killed-writer recovery and rollback
  checks passed. This does not claim forensic storage-media erasure.
- Origin validation supplements future room authentication; it is not presented as
  authentication. Frame numbers/cache bounds, service/control budgets, fragmented input,
  automatic pong work and raw pre-TLS connection count are bounded.
- Sensitive-result clearing preserves spent numbers and cannot recreate cached content.
  Native IDB upgrade purges old authority without hydrating it, preserves local settings
  and unrelated records, blocks older writers after success and rolls back failed writes.

No unresolved foundation finding was identified in this review. Admission/token ownership,
paired freshness, drawing confirmation, full input-to-page containment, operational setup
and final diagnostic/package policy require the later integrated review in T067. This is
not the completed application security review or authorization to release.

## Admission and initial presence increment

Verified locally after foundation commit `aae413f`: 21 service tests and two real local TLS/WSS contract scenarios passed. The admission suite covers 20 candidate attempts, first eligible selection, semantic repeat handling, original deadlines, pre-commit cancellation, consumed-grant/missing-room rejection, process-generation replay after metadata collection, uniform invalid invitation errors and near-expiry selection. A committed preparation marker is written atomically with first room creation; loss of a committed room cannot initialize a blank replacement. Installation IDs remain public routing hints, never authentication or a global admission index.

The WSS scenarios exercise blank snapshot application before mutual proof, both current connections, outsider isolation, selected binary-input retry barriers, independent explicit Retry and terminal revocation. This is server admission/presence evidence only: the installed extension still uses the earlier transport until its worker/UI migration is integrated. No public service or two-computer outcome is asserted. The owner confirmed no existing host is available; public-host gates remain open.

## Worker and invitation UI increment

The production worker entry now owns runtime v2 admission and WSS connections directly; it no longer creates or consults an offscreen owner. The popup uses private FV2 invitations, explicit consent/Copy, local-only controls, unchanged invitation expiry and scope-aware Leave copy. This increment supplies admission/blank-canvas integration; drawing is deliberately unavailable until the next reducer/journal increment. Legacy modules/assets remain temporarily in the source/build for their replacement tests and will be removed before packaging acceptance.

Native checks: two Chromium profiles create/join and prove mutual readiness without a reply code; close/reload restores the same invitation; unsubmitted popup input survives idle reads; service Leave clears both journals. A close-event regression was reproduced and corrected: native transport loss invalidates readiness immediately while already received terminal messages complete journal cleanup. The service no longer emits cancelled proof replies ahead of a terminal notification. Unit checks cover exact private journal records, one native intent, cancellation fences, actual runtime sender separation/eight-channel capacity and service-command rejection before application effects. The current unit suite passed 66 cases, including retained legacy regressions.

The five native migration schema/rollback probes use an isolated owned database name after the worker began opening the real production database at startup; this prevents fixture seeding from racing production migration. They test native IndexedDB transactions/version fencing, not the separately required real same-path extension upgrade observation. Actual upgrade trials remain open. No public host exists; private plain-loopback browser fixtures are not evidence of public TLS deployment.

## Ordered drawing and local elapsed-retention increment

The service now persists one global revision order and at most one unconfirmed receipt per member. A semantic retained repeat returns its original receipt without another effect, including while readiness is locked; older counters receive an obsolete result. The worker reserves each operation in its private journal before transmission and reconciles it from authenticated replacement snapshots. Accepted head pixels remain a separate translucent layer until the common applied prefix advances; acceptance alone cannot show shared confirmation. No next actor counter is allocated while its previous outcome is uncertain/unconfirmed.

Checks completed: 68 unit tests; 25 real SQLite/service tests; eight native drawing/popup cases, covering four edges/corners, cancelled newer input, palette colors/continuous strokes, unbound controls, held partner acknowledgements, 100 solo rejections and recovery of a confirmed drawing after worker-context reload. The independent TLS/WSS drawing contract verifies withheld application acknowledgements, exact repeat resolution and no extra revision after partner loss. One initial fixture readiness wait exceeded its old 4.5-second observation window while native functional tests ran concurrently; its isolated rerun passed. Initial synchronization is contractually bounded by 30 seconds; the fixture observation window will be aligned with that budget, separately from the unchanged five-second proof validity.

An isolated native run used a bounded opaque TCP proxy adding 50ms in each direction (100ms per-client service RTT), 100 simultaneous conflicts and 2,000 changed cells per member. From pre-request issuance through both service-observed applied acknowledgements, p95 was 206ms and maximum 208ms; maximum visible convergence was 287ms. This deliberately conservative start precedes service acceptance. All 200 expected revisions appeared exactly once. SQLite-only 100-trial ordering/duplicate checks measured p95 4ms, maximum 6ms. These are local fixtures, not public-network measurements or a room-throughput capacity claim.

Actual elapsed retention observation passed after **601,290ms**: a healthy service purged an unused invitation at its original deadline; a separately stopped service retained its synthetic recovery room on disk, then a fresh child process recovered/purged it after actual expiry before any listener existed. No test clock was advanced. Both disposable databases and TLS files were removed. This establishes the local service observation in T051; it does not establish host backup/snapshot/swap policy or every client/failure branch in T052.

Retention test source base: `ae8c0fc` plus this drawing increment. SHA-256 of the sorted `server/src/*.ts` and `shared/*.ts` inputs (path, NUL, bytes, NUL) was `8c4f82e2cb9311861f86d5eda69a8ededdafcbfed15ebc84314dc18aa0f0ce28`. Public hosting, two actual computers/networks and real user/upgrade observations remain unavailable. Other admission, lifecycle, recovery and removal checks remain explicitly open in tasks.md.

## Recovery ownership and terminal-pressure increment

Native recovery observation: 20 interruptions comprised five actual Node process kills/restarts, five creator socket losses, five partner socket losses and five whole-browser restarts. The revised observation waits for increased durable connection attempts and new volatile paired readiness, not a stale Connected label. All preserved the same room/member/installation and confirmed drawing; maximum recovery was 4,049ms. A separate child-process cut after SQLite acceptance but before the first patch recovered one previously uncertain operation exactly once, without resetting the canvas. These owned local process/browser fixtures are not two-computer/public-network observations.

The worker now has one fenced 0/1/3/7/15-second recovery schedule with a 30-second total budget; it does not block the expiry sweep awaiting socket work. Correlated asynchronous publications recheck the exact live native socket after IndexedDB completion. Monotonic expiry cannot renew from reads, a paused wall clock or stored state changes; only a fresh paired proof renews the local safety anchor. UI/native RPC issuance uses that same sleep-aware clock. Prepare work is cancelled on Leave, copied control credentials have one absolute five-second attempt, and closed socket hooks/queued payloads plus terminal canvas/invitation caches are released.

Two reproduced terminal-pressure defects were corrected: ordinary global message exhaustion previously also blocked control dispatch, and a pressured output queue could lose its terminal notification or alter an already sent duplicate number. Dedicated control dispatch and bounded terminal-frame replacement now pass their regression tests. Deletion under a full 256-slot metadata budget succeeds via its reserved terminal slot; both roles can end accepted/unconfirmed work using valid member authority despite stale optional creation grants. Failed deletion transactions roll back without an acknowledgement or lost drawing.

Native IndexedDB regressions now distinguish semantic ALREADY_ACTIVE/BUSY errors from storage failures; optional corrupt room/end metadata cannot block fixed-key local content purge. An unsafe/corrupt startup state is cleared before rendering if storage permits; clearing failure remains explicit. At this increment, 75 unit checks and 31 service checks passed, plus the native recovery/uncertain-effect scenarios and three native journal/runtime checks. Full lifecycle faults, broad no-readiness categories, packaging removal and final integrated release checks are still open.

## Browsing continuity and independent Retry increment

After source base `886833b`, all 11 native browsing/geometry/accessibility/isolation cases passed. Twenty scroll trials had maximum drift 0px. An isolated 30-trial run (20 tab switches, 10 reloads) preserved both membership identities and the confirmed drawing, with maximum usable-return time 109ms and zero unintended revisions. Permission revocation/regrant, ungranted destinations, worker termination, normal/non-normal window focus, keyboard placement/palette/Leave and hostile page-created frames were exercised. A reproduced return-from-popup-window defect required bounded reinjection of the currently authorized document after obsolete native channels finish disposal; ordinary permission discovery is still required on every injection. These are scripted local Chromium observations, not human usability or physical-network evidence.

The selected member's manual Retry barrier now survives another member's reconnect; each participant must independently clear their own barrier. The native two-profile regression passed. Invitation output after worker restoration is withheld until authenticated reconciliation, and consumed invitation material is cleared on the authoritative room-state update. Type checking passed.
