# Release evidence and outstanding observations

Evidence date: 2026-11-28. Status: **pre-release; physical-path and human review pending**.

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

## Human network/security review — pending

Constitution v2.0.0, Development and Review Workflow item 4 requires a human review
before merge/release of network flow, permissions, data handling, the full path from
peer input to effects, and truthful UI states. The automated evidence in network.md,
containment.md and privacy.md supports this review; it does not substitute for it.
No human review result is asserted. T074 therefore remains unchecked. Installation
and usage instructions are maintained in the project README.
