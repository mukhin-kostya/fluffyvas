# Release evidence and outstanding observations

Status updated: 2026-11-29. **Pre-release; physical-path and first-time usability
observations pending. AI security review recorded; no human security sign-off required.**

## Actual retention observation

`tests/release/retention-expiry.spec.ts` paired two isolated native Chrome installations,
committed a synthetic pixel, closed both native channels without Leave and waited on
real wall clocks. No clock advancement or shortened product deadline was used. Both
session and native-certificate/key records were absent after 601 seconds, with a
1,002 ms observed deletion delay after the stored deadline (limit: five seconds).
This observation ran on the US4 private package based on `dbbf13a`, before the final
cleanup-fault hardening; subsequent native lifecycle/fault regressions test that
hardening. Reproduce the approximately ten-minute observation with `npm run test:release`.

The private package uses native host-candidate loopback connections for repeatability.
This is actual elapsed retention evidence, not evidence of Cloudflare reachability or
two physical computers. It contains no real drawings or exported credentials.

## Required physical-path observation — pending

Use the production package on two physical computers on different networks. Complete
the two manual handoffs, grant only the intended sites, draw from each participant,
switch/reload tabs and test interruption/manual resume. Record browser/OS versions,
aggregate timing, success/failure and visible next actions, without connection codes,
addresses, sensitive screenshots, packet contents or real support drawings. Confirm
the successful path uses native direct WebRTC and Cloudflare discovery, with no
signaling service, TURN, WebSocket or fallback. A failed direct path must remain locked
with actionable text. No such physical-network observation has been made in this run.

## AI network/security review — completed for the reviewed source

On 2026-11-29 the project owner removed mandatory human security sign-off through
constitution v3.0.0. The existing AI source review and its verified corrections satisfy
the review requirement for source revision `994fbffaef06e65f283f5936f42579c43a67b375`.
This records the implementation/convergence review already performed, not a new
independent audit or an assertion that automated tests alone constitute a review.

Reviewed scope and evidence:

The later first-import diagnostic correction and affected-path AI review are recorded
in [pairing-failure.md](pairing-failure.md); the earlier source checkpoint below remains
the evidence for the unchanged implementation paths.

- Network flow and production permissions/resources: the native RTC adapter and factory,
  bounded send queue and page/site-access boundary; [network.md](network.md), the
  production manifest/policy audits and native configuration contracts.
- The complete peer-input-to-effect path: `src/protocol/peer-validation.ts`, protocol
  sequencing/follower handlers, `src/offscreen/coordinator.ts` and the effect runner;
  [containment.md](containment.md) records malicious connected peers in both roles and
  unchanged unrelated page/browser/preferences/permissions/storage.
- Local sender authority and page isolation: runtime validation/router/endpoint,
  active-view ownership and the content shell; native runtime and containment checks,
  including the corrected end-to-end reserved Leave slot.
- Data handling: identity/session storage, expiry and lifecycle cleanup;
  [privacy.md](privacy.md) and [convergence.md](convergence.md) cover retention, failed
  deletion, stale results, managed input/output cleanup and copied-code disclosures.
- Truthful UI: popup status/error ownership and overlay input/pending confirmation;
  [convergence.md](convergence.md) records cancellation, stale-alert and boundary-input
  corrections with regression evidence.

The convergence review found seven gaps; T075–T081 corrected all seven. The final
[CI run](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46196576976) passed
161 tests and the production policy audit for that source. No unresolved security
finding is recorded within the reviewed scope. Future security-relevant source changes
require review and verification of their affected paths under the same constitution.

Limitations: these checks do not establish immunity to all attacks, external Cloudflare
reachability or a successful path between two physical networks. T074 stays unchecked
for the missing physical-path observation; first-time human usability under T070 also
remains pending. No human security review is claimed or required. Installation and usage
instructions are maintained in the project README.
