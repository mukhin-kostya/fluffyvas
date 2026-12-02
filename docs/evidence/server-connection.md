# Server Connection Implementation Evidence

**Current convergence follow-up (2026-11-30)**: Phase9 corrects findings that supersede the earlier broad completion claims below. Local functional and isolated performance checks and all46 Linux service checks passed. The full Linux pipeline passed at `73b1e23`; see the final source/results section below. The earlier failed runs and corrections remain recorded. Public-host/network/participant gates remain unperformed. Earlier revision-specific results are retained as history.

## Scope and current status

The local WSS implementation and changed-path AI review are complete at source
`4ca457ffbc160c2e688158748855ced1743e24df`. The current source/build has one WSS transport;
retired RTC/offscreen production modules and assumptions were removed. Read the latest
verification and requirement mapping below; earlier sections are historical increments.
A production deployment/package configured for the owner's endpoint is unavailable.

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

## Integrated verification — 2026-11-30 local date

Source: `4ca457ffbc160c2e688158748855ced1743e24df`; pinned Node26.13.1 and Playwright Chromium on desktop macOS. The complete available functional/audit pipeline passed. Subsequent focused checks covered the additional failed-local-Leave and counter/presence/capacity regressions. Historical v1-only tests were retired with their implementations; their old counts are not current WSS acceptance.

| Check | Actual outcome |
| --- | --- |
| Type checking and whitespace | Passed all four contexts, including the safe browser reporter; `git diff --check` passed |
| Current unit suite | 35 passed |
| Current service suite | 39 passed; one Linux-only lifetime-lock check skipped on macOS |
| Local preference authority integration | 1 passed |
| Native WSS contracts | Full-run19 passed; focused failed-local-Leave case also passed |
| Native browser scenarios | 29 passed: drawing/pending, admission closure/cancel, isolation, offline Leave, recovery, permissions, placement, focus and accessibility |
| Scripted same-path upgrade | 2 passed from the pinned archived source, explicit native package reload then restart, unchanged extension identity, migration barrier, retained preferences/sentinels, no old offscreen context and no service prepare/room upload |
| Production-policy syntax build/audit | Passed in a removed private artifact; no origin was contacted or assigned to deployment |
| Server build/audit | Passed; only production main/check-config/init-key entries and pinned server dependency |
| Isolated return timing | 20 tab switches +10 reloads: maximum77ms, zero extra members/unintended revisions |
| Scroll/geometry | 20 scroll trials, maximum0px drift; four handles/zoom/compact/resize/local settings checks passed |
| Isolated WSS timing/convergence | 100 simultaneous trials, 2,000 changed cells/member, 100ms injected per-client RTT: pre-request-to-both-applied p95208ms, maximum210ms, maximum visible convergence292ms; exactly200 revisions, zero duplicates |
| Recoverable interruptions | 20 including five real Node kills/restarts and five whole-browser restarts; maximum4,070ms in the integrated run; no new rooms or lost confirmed drawing |
| Non-readiness | 100 rejected edits across seven stages: solo, joining, delayed synchronization, absent partner, service loss, local expired access, ended access; zero accepted service revisions |
| Concurrent invitation races | 20 real simultaneous two-candidate WSS races: exactly20 selected partners, zero extra members |
| Unknown admission/draw outcomes | Process death after accepted create/join output and after drawing commit reconciles the same room/member/effect; no silent blank replacement |
| Failed/offline Leave | Both roles clear local credentials without claiming remote deletion; native IDB failure stays locked, explicit retry purges; service transaction failure cannot acknowledge deletion |

The accepted-latency observation deliberately starts before local request issuance, so it bounds acceptance-to-partner application conservatively. This local workload is not an Internet latency or eight-room host-throughput claim. Package-policy testing uses the non-contacted syntax origin stated in `scripts/test-packaging.mjs`; it never creates the owner's production `dist/extension`. Actual production packaging needs the missing SERVICE_ORIGIN. CI is wired for Ubuntu24.04 and optional production packaging from its repository variable; an in-progress/unknown CI run is not a recorded pass.

The same-path upgrade observations are scripted synthetic old active/pending storage cases, not ten first-time human upgrade trials or verified live sessions between real people. The fixture must explicitly reload the unpacked package: restarting Chrome alone can retain its previous worker code cache. It waits for an actual v2 view-read response before examining migration, so a default initial UI label cannot be counted as migration success.

### Resource and parser checks

| Canonical bound | Local code/test evidence and limit |
| --- | --- |
| 8 room/grant reservations;256 actual+reserved metadata;16MiB SQLite | Eight live rooms reject a ninth without eviction; full metadata still leaves a reserved end slot. Effective4096-page cap, fixed tables and checked storage pragmas. Eight-room disposable storage measured110,592bytes; process RSS96,354,304bytes and CPU30,043µs in that local safety-cap run, not host workload capacity. |
| 32 ordinary /16 unauthenticated /8 control /64 raw connections | Actual local TLS socket-cap tests and raw pre-TLS overflow checks passed. Controlled opening clocks isolate fixed slot caps from token replenishment; they are not elapsed-time evidence. |
| Open rates: source2/s burst8, global16/s burst32; separate control source2/s burst4, global8/s burst16;256 sources/60s | Bucket boundary/backwards-time/idle-source tests; separate real control dispatch under ordinary exhaustion. |
| Selected100/s burst200; process500/s burst1000; cells256/s burst512; control dispatch8/s burst16 | Closed quotas in Peer/Drawing; ordinary/control exhaustion regression and workload tests. These are enforced safety bounds, not measured public capacity. |
| 5s authentication/header deadline;8192-byte/32 headers; no request-body API | Native server options inspected/tested; fixed HTTP404 and TLS/origin failures. |
| 16KiB text frame;128 cells;32frames/512KiB queues;64KiB pause/16KiB resume;2s stall | Schema largest-input/rejection checks, bounded worker/native queues, terminal numbering/pressure and actual two-second synthetic slow-consumer observation. |
| ws options: no compression, UTF-8 validation,16 fragments,32 buffered chunks,8 automatic pongs | Exact transport options plus real fragmented-input/automatic-pong rejection tests. |
| JSON depth8,24 object fields,128 array elements,2048 traversed values; duplicate/prototype/unsafe-number rejection | Shared bounded parser/schema tests; exact finite directional registries. No malformed input reaches arbitrary browser effects. |
| Room body32KiB; fixed local6 record keys;128 terminal markers; directional digest/reply windows | Stored schemas/corruption tests, migration/IDB rollback, numbered duplicate/cache clearing tests, no growing history. |
| Sweep1s / healthy deletion<=5s; retry2/4/8/16/30s; five-second proof /30s work /ten-minute retention | Reducer/expiry/clock source review and service/native faults; real601,290ms retention remains the separately pinned earlier observation. |
| systemd512MiB /swap0 /restricted writes/UID/capabilities/core/FD/tasks | Supplied configuration and reviewed launcher; effective settings and root-owned certificate renewal on an actual Linux host are still unobserved. |

### Requirements and actual evidence

| Requirement | Evidence / remaining boundary |
| --- | --- |
| FR-001 | Worker WSS + private service fixtures, both package audits; actual public endpoint absent |
| FR-002 | One-intent journal, room/member token admission, concurrent races |
| FR-003 | Consent/explicit Copy/cancel/close/reopen native UI tests |
| FR-004 | Single-use invitation/selection/self/outsider/near-expiry service tests;20 actual races |
| FR-005 | Semantic/numbered repeats, uncertain create/join/draw cuts, no extra effects |
| FR-006 | Native64x64 renderer, palette/continuous strokes and boundary tests |
| FR-007 | Global ordered revisions, same-cell concurrency and100 native trials |
| FR-008 | Held partner application, separate pending layer, common prefix, epoch confirmation fence |
| FR-009 |100 rejected non-ready actions over seven stages; bound palette gating |
| FR-010 | Text statuses/keyboard controls; real-person comprehension remains open |
| FR-011 | Initial applied-before-proof, current paired challenge, immediate loss/five-second proof fences |
| FR-012 | Durable attempt ownership,0/1/3/7/15 schedule,30-second budget and unknown outcomes |
| FR-013 |20 actual recoveries with same members/drawing and no new invitation |
| FR-014 | Fresh mutual-only retention, clock/sleep/rollback/restart and pinned elapsed observation |
| FR-015 | Capacity, storage, malformed-frame/manual Retry and unreachable-service native cases |
| FR-016 | Current granted document/view leases;30 returns, worker and window focus cases |
| FR-017 | Four handles/zoom/resize/compact and20 zero-drift scroll trials |
| FR-018 | Local-only color/position authority, preservation across tabs/Leave/scripted upgrades |
| FR-019 | Permission revoke/regrant, denied/unsupported destinations and hostile-page tests |
| FR-020 | Service visibility/bearer/retention/external-copy disclosure before consent |
| FR-021 | Native Node TLS trust/wrong-host/reload checks; public Chrome WSS and actual renewal absent |
| FR-022 | Exact finite shared/runtime schemas, numbered windows and native/service containment |
| FR-023 | Resource checks above, controlled malformed/flood/pressure and capacity cases |
| FR-024 | Either-role terminal authentication/control priority, commit failure, offline/local failure and scope-aware copy |
| FR-025 | Invitation/pairing/recovery expiry checks and actual elapsed purge-before-listen observation |
| FR-026 | Fixed-code/aggregate reporters, no CI artifacts, no app history/backup routes; real host exclusions absent |
| FR-027 | English named keyboard/text controls; actual user comprehension unobserved |
| FR-028 | Pinned native schema +two same-path reloads, preserved local preferences/identity and no legacy upload; real upgrade trials absent |

| Success criterion | Actual status |
| --- | --- |
| SC-001 | Automated invitation/first pixel passes;9/10 real first-time pairs and physical networks unobserved |
| SC-002 |100 attempts/seven stages, zero accepted effects; proof and loss fences tested |
| SC-003 | Local100ms RTT workload p95208ms/max210ms conservative application bound; public path unobserved |
| SC-004 |100 simultaneous trials/200 revisions converge within292ms, zero duplicate effects; uncertain commit recovery tested |
| SC-005 |30 returns maximum77ms,20 scrolls0px drift; no extra members or unintended cells |
| SC-006 |20 recoverable interruptions, maximum4,070ms; same membership/drawing |
| SC-007 | Schema/outsider/hostile service/page/pressure cases and20 concurrent races pass locally |
| SC-008 | Local failure/control/elapsed retention evidence recorded; host snapshot/swap/dump/deletion configuration unobserved |
| SC-009 | Scripted keyboard/text checks pass;9/10 actual participant comprehension unobserved |
| SC-010 | Two scripted same-path upgrades pass;ten real upgrade observations remain unperformed |

### Open release prerequisites

The owner supplied no host. T062's actual production Chrome WSS exercise, T065's actual origin repository configuration and T066's owner-configured production pipeline remain open alongside T068/T069/T070. Their independent code/scripts/local tests are implemented, but missing deployment inputs or observations cannot be inferred from loopback fixtures. No public resources were bought or provisioned. All other task completion markers refer to work actually performed. The [changed-path AI review](../security/server-connection-review.md) records resolved findings and these limits; it is not permission to bypass them.

### Linux CI follow-up

The first Ubuntu24.04 run of `4ca457f` passed35 unit,40 service (zero skips),1 authority integration,20 native contracts and29 browser cases. Its upgrade stage failed because checkout fetched only the latest commit, so the pinned historical source was unavailable; later stages were correctly skipped. This is recorded as a failed CI run, not a successful full pipeline. The follow-up `4537228129037b0b85b9bb7ec2fa9ed119b703e0` fetches full history and adds fixed missing-source diagnostics without changing production code. Local type checking and both upgrade cases passed after that fixture/configuration change. The [follow-up Linux CI run](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46301807633) passed the complete functional, scripted-upgrade, package-audit and isolated-performance stages. The actual configured production package remains conditional on the absent operator origin; public deployment is not inferred. The hosted-runner-only fixture in `7926944689ce782127eddd94417aa945a3b64141` subsequently passed all10 launcher stages, and the Linux service suite passed41 cases with zero skips. It exercised the actual unprivileged start script, root-owned protected temporary TLS under `/run`, preflight without touching live room storage, refusal of a second process holding the same lock, graceful shutdown/restart, unchanged membership/original remaining deadline, a fresh grant generation, old-grant rejection, SIGHUP and authenticated Leave. It installs no systemd service, changes no `/etc` paths, uses explicit test-CA trust and cleans its disposable files. Actual ACME renewal/systemd safeguards on the owner's host remain T068.

That later CI run failed one recovery observation after all41 service checks passed: the observer waited15 seconds, excluding the final automatic attempt scheduled at15 seconds. The observer is now allowed the contracted30-second window, with the existing measured maximum still required to remain below30 seconds; sanitized failure-stage counters were added. The affected two local native recovery cases passed (20 interruptions, maximum3,839ms, no new room/lost drawing). This records the failed run rather than treating it as a complete pipeline pass; the [final CI confirmation](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46302956113) at `77b3365ea439bd63b853dd27446b5404a36361a8` passed.

### Final available CI confirmation

[Ubuntu24.04 run46302956113](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46302956113), source `77b3365ea439bd63b853dd27446b5404a36361a8`, completed successfully. Production source is byte-identical to reviewed `4ca457f`; the intervening changes concern CI history, safe fixture diagnostics, the Linux launcher fixture and recovery observation. Actual totals:35 unit +41 service +1 authority integration +20 native contract +29 end-to-end +2 scripted upgrade +2 isolated performance cases =130 passed, zero failed/skipped test cases. Both package audits passed. The optional owner-configured production packaging step and separately requested actual-time retention step were skipped, not counted as passes.

All10 real launcher stages passed. Twenty recovery interruptions preserved membership/drawing with maximum4,039ms. Thirty returns had maximum89ms and no extra members/unintended revisions. The100-trial100ms RTT drawing workload measured p95199ms, maximum340ms, maximum visible convergence424ms and zero duplicate revisions. These are synthetic hosted-runner/local-network measurements, not actual public-host/network/participant observations. The earlier ten-minute elapsed retention record retains its original source/time provenance. T062/T065/T066/T068/T069/T070 remain open for the explicitly absent production inputs and real observations.

## Phase9 convergence remediation — 2026-11-30

Source: `bb47cad9892bc1a2324aff59e4bd6ad4c579ce40`. This section supersedes earlier broad
completion/security claims where F1–F6 exposed combinations not covered by those tests.
The previous passes remain evidence only for their recorded scenarios and revisions.

Implemented T072–T075/T077; T076 has passed local TLS checks and awaits its Linux
launcher/renewal-hook run. No public host or actual endpoint has been supplied.

| Finding | Changed behavior and actual local evidence |
| --- | --- |
| F1 / T072 | `Peer.fail` fences receive/send/enqueue before synchronous hooks. The new live SQLite/WSS two-room regression failed before the fix (three reentrant failure calls with the test's stack guard), then passed for stalled output, invalid binary input and a 205-message member flood. The unrelated ready room and drawing remain intact. |
| F2 / T073 | Received termination immediately retires volatile member/view/proof/recovery state; an IndexedDB purge failure publishes a locked deletion error. Both-role native journal tests and two real worker/popup/overlay cases pass, including zero retained/rendered canvas, disabled new admission, repeated failed Leave without misleading Retry, and successful subsequent local clearing with already-acknowledged remote deletion. No failed persistent purge is labelled successful. |
| F3 / T074 | Retry owns its preparation intent, refuses pending Leave/concurrent Retry, and assigns awaited state only after an epoch check. Connection ownership is an epoch rather than a shared boolean. Native journal interleavings, repeated Leave, held preparation and delayed response checks pass; no Retry/state resurrection follows local termination. |
| F4 / T075 | Finite PARTNER_UNAVAILABLE projection distinguishes a missing selected participant from this device losing the service. Negative presence results preserve the known cause; new synchronization/proof supersedes it. Native two-view tests clear obsolete transport feedback while retaining current rejected-input feedback. Popup and overlay distinguish partner absence from service outage. |
| F5 / T076 | Startup and reload share hostname/not-before/not-after/key-pair validation; invalid candidates leave the working context untouched. Local real-TLS tests pass for wrong hostname and controlled expired/future validity, retained handshake and valid reload. The renewal hook fixes one root-configured lineage/hostname, validates before atomic publication and keeps one prior pair. Linux root-protected publication/SIGHUP cases are pending below; no installed ACME service is claimed. |
| F6 / T077 | `test:public` builds/audits dist/extension and exposes a separate opt-in public project for two production profiles, normal browser TLS, invitation, drawing both ways, confirmation and Leave. It checks existing IDs rather than introducing a key. Missing-authorized-input regressions pass; a direct unconfigured public invocation reports one skipped case, and the runner exits2 before build/contact. Actual public execution is UNPERFORMED. |

Local verification used pinned Node26.13.1 and disposable native Chromium profiles on
macOS. The complete functional pipeline passed; final focused reruns cover changes made
after its initial test discovery. Counts below are distinct cases, not summed reruns:

| Validation group | Result |
| --- | --- |
| Four TypeScript configurations | Passed at final source |
| Unit | 36 passed |
| Service/SQLite/WSS | Latest final run:43 passed,3 Linux-only checks skipped |
| Native authority integration | 1 passed |
| Native contracts | 24 passed; final five-case terminal regression rerun passed |
| Browser functional | 31 full-run cases plus2 final worker-purge cases passed |
| Same-path scripted upgrade | 2 passed |
| Extension package policy / server build+audit | Passed; private popup/room probes are explicitly rejected by the production audit |
| Public precondition / project | Missing-input runner exited2 with fixed UNPERFORMED code; direct project invocation skipped1; no public connection attempted |
| Shell syntax / whitespace | Passed |

Isolated timing after functional work:30 tab/reload trials maximum72ms to usability;
100 drawing trials at100ms client RTT,2000 changed pixels/member, p95 accepted visibility
upper bound206ms, maximum211ms, maximum convergence292ms, duplicate revisions0. The
20-interruption contract run recovered within3852ms maximum, with no new rooms or lost
revisions. These are local fixture measurements, not actual-host capacity or public PKI.

Linux CI for this source: [run46365436848](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46365436848), pending when this section was written. Record its actual outcome before closing T076.
The real601290ms retention observation remains pinned to its earlier recorded source;
it was not rerun or relabelled. T062/T065/T066 still lack configured production-origin
verification; T068–T070 still require the existing host, physical networks and actual
participant observations. No hosting, DNS, certificates or paid resources were provisioned.


Linux follow-up at `bb47cad`:45/46 service checks passed, including the three new
real-process TLS reload checks and the ten launcher stages. The renewal-hook check
failed and prevented the remaining CI stages from running. The source of OpenSSL3.0
[`x509.c`](https://github.com/openssl/openssl/blob/openssl-3.0.13/apps/x509.c#L988)
shows that `x509 -noout -checkhost` discards the check result and exits0; local
OpenSSL3.6 instead rejected the mismatch. The hook now uses
[`verify` hostname/purpose verification](https://docs.openssl.org/3.0/man1/openssl-verification-options/)
with the local candidate as an explicit partial-chain trust anchor for this prepublication
check only. This is not a browser trust override. Normal Chrome PKI and Node hostname/date
validation stay enabled. The failed run remains recorded; repeat Linux verification is
required before T076 closes.


Second Linux run: [run46365867798](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46365867798)
at `ad32b141d2c7aa9ac5ef3b37b5b1338507a0760b` passed36 unit, all46 service checks,
the authority integration and23/24 native contracts. New Linux evidence includes
7 renewal-hook checks,3 real-process TLS rotation checks and10 launcher stages.
One role's remote-termination/storage-failure case failed, so later UI/audit/timing
stages did not execute in that run. It is not recorded as a green pipeline.

The remote-termination failure was then reproduced deterministically for BOTH roles
locally by holding a completed native-IDB member update while the socket closed with
room.ended queued behind it. The old post-await usability guard rejected the earlier
received frame and retired the client before it could process termination. The current
coordinator lets the same current, non-retired client drain validated received frames;
new sends, drawing and Connected still require actual socket usability. It does not
reopen the socket, bypass frame validation or accept frames from a retired epoch.
The deterministic cases now pass, including drawing rejection before releasing the
held update, visible failed purge and successful repeated Leave. Focused drawing and
native worker/UI regressions are rerun; a final full Linux run remains required.


Status follow-up after `802ce66`: a focused native test reproduced an ordinary
partner-absence notification replacing the primary protocol error while explicit Retry
was still required. The service now emits no replacement absence cause for a member
with a manual-retry barrier, and negative presence results preserve that barrier/cause
in the worker. A native assertion checks that the original invalid-message explanation
remains readable until Retry; the ordinary absent-partner versus service-down cases
remain separate. This is within T075, not a new capability or product behavior.


## Final Phase9 source and verification

Reviewed and verified source: **`73b1e23f0f6bd6efa85d8fb6f28c85daaad2e949`**.
[Linux CI run46367047847](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46367047847)
completed successfully on Ubuntu24.04 with Node26.13.1 and native Chromium159.0.8154.6.
The full functional pipeline and isolated timing passed at this exact source:
36 unit +46 service +1 authority integration +24 native contract +33 browser functional
+2 scripted upgrade +2 isolated performance cases = **144 passed**, zero failures/skips
within those groups. Both package-policy audits and all four TypeScript contexts passed.

The Linux service results include7 root-protected renewal-hook checks,3 real-process
TLS replacement checks and10 launcher stages. Both-role delayed-IDB/closed-socket
termination regressions and the primary-protocol-error retention assertion passed in
the full native run. Final interruption recovery maximum3523ms;30 tab/reload trials
maximum95ms;100 drawing trials at100ms RTT/member had p95 accepted-visibility upper
bound196ms, maximum224ms, maximum convergence316ms and zero duplicate revisions.
These are fixture observations, not a throughput or usability claim for a public host.

T072–T077 are complete. The follow-up AI review traced the final terminal queue guard
and primary-error preservation through the existing current-client/epoch/schema gates;
actual socket usability still controls all new sending/readiness/drawing. No additional
release-blocking code finding was identified in this bounded review. The previous two
failed runs and superseded/cancelled `802ce66` run are not represented as successes.

Optional actual-origin packaging, public WSS acceptance and the separate elapsed-retention
step were skipped in this push run. No configured production endpoint, public certificate,
actual host, physical two-computer test or participant observation is claimed. The earlier
elapsed-retention observation remains tied to its original source. T062/T065/T066 and
T068/T069/T070 remain unchecked; there is no supplied host and no deployment/purchase.
Subsequent evidence/task-status commits change documentation only; the reviewed source
above identifies the implementation verified by this run.

## First authorized public deployment — 2026-12-02

The previously missing host/domain inputs have been supplied. The owner requested
HTTPS migration of an existing nginx static site and backend deployment at
`https://fluffyvas.site`. Public production-extension create/join/two-way drawing/
confirmation/Leave passed twice, including after a protected-key-preserving restart.
TLS issuance, webroot renewal dry-run, shared deploy-hook and preservation of all4
existing static files passed. Full scope, failed prerequisites, observed safeguards and
remaining provider/physical-network/participant gates are in
[deployment evidence](deployment-fluffyvas-site.md). Historical no-host statements above
apply only to their recorded increments.

Final shared-host source `3673bfaf18aa10750e0c1a8a8d3c27353140da7f` passed the complete
Linux pipeline:145 cases, both package audits and four type contexts. The actual origin
production build and public functional probe passed separately on the authorized host,
including after restart. See the deployment report for exact metrics and preserved failed
runs. T066's implemented pipeline/limits evidence is complete; repository-variable wiring
(T065), provider exclusions (T068) and physical-network/participant observations (T069/T070)
remain explicit open gates.
