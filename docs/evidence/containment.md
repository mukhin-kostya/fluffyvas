# Connected-peer containment acceptance

Observed: 2026-11-28. Synthetic data only. Reproduce with `npm run test:contract`
and `npm run test:e2e` after installing the documented toolchain.

`connected-attacker.test.ts` sends raw frames over actual native DTLS/SCTP data
channels after successful pairing. Fifteen cases run against each role: preference
and privileged commands, arbitrary network commands, fake status, HTML, extra fields,
wrong roles/generations/correlations, changed repeats, oversized/binary input, floods,
exact duplicates and authenticated Leave. Thirty cases passed. Invalid input locks
drawing, closes the affected connection and requires explicit Retry without renewing
retention or changing confirmed/prepared history. Exact duplicates preserve readiness
without repeated effects. Authenticated Leave deletes the current session only.
Processing is bounded and checked against a two-second ceiling.

`containment.spec.ts` runs eight additional cases through the real popup, offscreen
owner, worker, bound overlay and host shell: preference injection, HTML, flooding and
Leave, each from both roles. All passed. Assertions compare the unrelated host DOM,
page location and local storage, local color and placement, Chrome permissions,
tab/window counts, unrelated extension JSON and an unrelated IndexedDB sentinel.
Clipboard method traps observe zero clipboard calls from peer input; the tests do
not read or overwrite the user's system clipboard. The private overlay memory probe
confirms that Leave removes retained canvas references and rendered canvases.

Private hooks exist only in `.test-build`; the production audit rejects their names
and packaged harness resources. These checks demonstrate the stated capability
boundary for this matrix, not immunity to every possible attack. Native host-only
ICE is used for repeatability; external STUN reachability is separate release work.
