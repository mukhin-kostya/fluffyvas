# Implementation validation

The 2026-11-29 convergence corrections and latest validation are recorded in
[convergence.md](convergence.md). The original implementation checkpoint below remains
historical evidence for its stated source and date.

Evidence date: 2026-11-28. English source/UI/documentation; user-facing progress in Russian.

The implementation covers manual two-party pairing, native encrypted shared drawing,
durable conflict ordering, original-identity recovery, one focused authorized tab view,
local edge/keyboard movement, fixed scrolling and compact controls. There is no solo
drawing, application server, WebSocket, TURN fallback, React or generic remote command.

## Reproducible checks

Use Node 26.x, `npm ci`, `npx playwright install chromium`, then `npm test` followed
by `npm run test:performance` alone. `npm test` builds and audits production as well
as building the separate private native test package. The real ten-minute observation
is optional via `npm run test:release`; it is not simulated in the routine pipeline.

Local clean-install result: **PASS**. `npm ci` and the documented browser install
completed; `npm test` passed 45 unit, 7 integration, 61 contract and 27 browser tests.
All four isolated performance tests passed afterward. An additional native contract
then closed and relaunched **both complete Chromium processes** using their persisted
profiles, reused the original certificate private keys and restored the confirmed
canvas through manual resume. It passed, bringing contract coverage to 62 tests.
Strict TypeScript including unused locals/parameters, production audits and diff
whitespace checks passed. The final production audit inspected 12 local assets and
399,178 JavaScript bytes. Timing results are in performance.md.

GitHub-hosted CI: **PASS** on source commit `e2b4108`,
[run 46190238897](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46190238897).
The Ubuntu 24.04 clean install, production build/audits, 45 unit, 7 integration,
62 native contract, 27 browser and 4 isolated performance tests all passed (145 total).
The compact-view test reacquires the current authorized iframe after real toolbar-popup
focus changes; it also passed on Linux. The optional ten-minute retention step was
skipped in routine CI; its separately executed real observation is recorded in release.md.
Documentation-only status updates do not rerun the unchanged source through CI.

CI uses `.github/workflows/ci.yml`, pinned official
[checkout](https://github.com/actions/checkout/releases/tag/v7.0.1) and
[setup-node](https://github.com/actions/setup-node/releases/tag/v7.1.0) releases,
Node 26.13.1 and Ubuntu 24.04. Functional tests precede isolated measurements. An explicit
manual workflow option runs the actual retention observation. Repository token access
is read-only and checkout does not persist credentials. No browser profiles, traces,
screenshots, error-context DOM or storage/connection artifacts are uploaded; reports
contain aggregate test names/counts/timings only.

## Evidence map and remaining work

- Requirements quality: both delegated review checklists are fully checked (16 built-in,
  32 security items); this is distinct from implementation acceptance.
- Native pairing/drawing/recovery/views/movement: us1.md, us2.md, us5.md, us3.md, us4.md.
- Connected attacker and host boundary: containment.md plus the native runtime suites.
- Production network/permissions/CSP/resources: network.md and the build audits.
- Deletion, rollback, storage failures, metadata exceptions: privacy.md.
- Required controlled trial counts and timing: performance.md.
- Automated accessibility and missing human observations: usability.md.
- Actual elapsed expiry, completed AI security review and pending physical path: release.md.

T070 stays unchecked until the required first-time pairs and status-comprehension
observations exist. T074 stays unchecked until the two physical computers/different
networks are observed. The AI security review is recorded in release.md under
constitution v3.0.0; human security sign-off is not required. Automated success does
not complete the missing usability or physical-path observations. The package is locally
installable; this document does not declare it approved for release.
