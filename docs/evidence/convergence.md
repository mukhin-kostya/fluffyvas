# Convergence correction evidence

Date: 2026-11-29. Scope: T075–T081. Synthetic data only; no raw codes, addresses,
identity pins, personal pages or support drawings are recorded here.

## T075–T076: managed code lifetime and disclosure

Four new native-browser regression cases initially failed against the previous package.
After correction all four passed: Leave/Cancel clear both managed code fields, ordinary
idle reads preserve fresh input, simulated popup-clock expiry clears the fields, a canceled
create cannot repopulate them, and native peer Leave clears retained popup input.
The expiry regression advances only the popup wall clock; actual elapsed session expiry
is the separately recorded release observation, not a claim made by this short test.

Terminal exchange transitions invalidate the popup's intent owner. Local Leave/Cancel
clear input/output before awaiting their result; repeated idle status reads do not erase
new typing. Full normal popup pairing and manual recovery also passed after this change.

The consent disclosure now explicitly describes copied addresses/temporary ICE credentials
and the possibility that substituted messages select a different peer. The production
popup test verifies the text before consent. No account or exchange-method restriction
was added. The four new browser cases, native popup pairing, manual recovery and strict
TypeScript passed at this checkpoint. Later correction results follow below.

## T077–T078: cancellation and truthful status

Input now keeps bounded unsent, in-flight and admitted preview state separately.
Blur/cancel removes only unsent cells. Pending admitted work keeps its pending layer;
confirmation requires an admitted local batch, a sufficiently fresh correlated read and
the coordinator's quiescent confirmed state. A peer-only revision cannot confirm canceled
input. Discarded unsent work is disclosed alongside pending/submitted status.

Two deterministic cancellation tests first reproduced the old behavior and then passed.
Native-browser cases send real pointer input with a controlled cancellation event after
the production pointer handler, before the first 16 ms flush. Both the canceled-before-
send and admitted-plus-newer-unsent cases passed, including a later peer edit, final ACK,
unchanged canceled pixel and the next gesture. These controlled DOM cancellation faults
do not claim an operating-system focus-loss observation.

Popup connection errors now follow authoritative state; separate local action errors
remain readable until another intent or a matching authoritative error takes ownership.
Both new native tests initially failed, then passed: recovery from another local popup
retires the observer's old alert, an overlay Leave clears it, and an invalid local code
remains readable through subsequent polling.

## T079: reserved Leave capacity across the full runtime route

The shared worker-to-coordinator command map now admits at most 15 ordinary requests,
retaining the sixteenth slot for Leave. The client and offscreen receiver keep their
existing matching bounds. The integration regression uses two actual RuntimeClient
instances, RuntimeRouter and RuntimeEndpoint, not a replacement coordinator dispatcher.
It holds 15 ordinary calls, rejects another with BUSY, forwards Leave, clears pending
session outcomes to STALE_ATTEMPT and keeps the native-Port model open. Before correction
the extra ordinary request closed the receive window with OUTCOME_UNKNOWN. The complete
eight-test integration suite passed after correction.

## T080–T081: boundary segments and bounded escaped input

An outside pointer sample now clips/interpolates the last in-bounds segment before
ending capture. Deterministic tests cover four sides and two diagonal corners, valid
cell bounds and no resumed gesture on held re-entry. The native canvas test verifies
the resulting pixels at all six exits. Both forms passed after reproducing the old
one-cell result for the rightward exit.

Pasted text is sized before posting against the largest forwarded envelope, including
escaping, maximum-width counters and the worker request-key wrapper. Oversized input
uses the existing no-text count-only rejection command. Client and broker validate a
local request before consuming its outgoing number; the rejected-envelope regression
now observes contiguous numbers. There are no wire-schema, permission or endpoint changes.

The browser regression inserts bounded synthetic DOM input; it never reads or writes the
system clipboard. Five escaped invalid inputs reach the independent import cooldown,
while creating an offer still works. A separate native pair stays Connected, retains
one handshake and accepts a subsequent local palette action. The tests passed; raw
96 KiB and escaped wrapper boundaries also pass deterministic checks.

The disposable website fixture explicitly closes only its own sockets on teardown,
including browser preconnects that have not sent an HTTP request. This removes an
unbounded test-cleanup wait without adding an application server or runtime behavior.

## Integrated local checkpoint

`npm test` passed 50 unit, 8 integration, 62 native contract and 37 browser tests.
All four isolated measurement tests passed afterward: 2,000 cells at p95 436 ms,
maximum 441 ms, sampled native RTT maximum 1.00 ms plus 90 ms configured delay;
100 simultaneous conflicts converged within 469 ms; 30 selections/reloads restored
the view within 52 ms; 20 recovery trials completed within 266 ms. No second handshake
was introduced on the surviving-channel path.

A final popup refinement also fences refresh replies/errors by the local intent owner,
so an older read cannot undo a terminal cleanup or overwrite a newer action. All 11
pairing/recovery browser cases and the native popup contract passed after that refinement.
Invalid-input accounting is independent of exchange ownership: five malformed escaped
inputs in one event turn each reach accounting without stealing a pending exchange's
intent. Both final escaped-input browser regressions passed after this adjustment.

The exact final production package passed both audits: 12 local assets, 403,533 JavaScript
bytes, one fixed STUN endpoint, no application fetch/WebSocket/relay/remote code/test
bridge. Strict TypeScript including unused locals/parameters and patch whitespace passed.
T070 usability and T074 physical-path acceptance remain pending; these corrections do
not complete those observations. Constitution v3.0.0 subsequently removed mandatory
human security sign-off; the completed AI review is recorded in [release.md](release.md).

## GitHub-hosted final checkpoint

On November 29, 2026 (Asia/Yekaterinburg),
[run 46196576976](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46196576976)
completed successfully on Ubuntu 24.04 for source commit
`994fbffaef06e65f283f5936f42579c43a67b375`. All 161 tests passed: 50 unit,
8 integration, 62 native contract, 37 browser and 4 isolated measurement tests.
The production policy audit passed with the same 12 assets and 403,533 JavaScript
bytes. No private browser artifacts were uploaded.

The hosted measurements observed 2,000 cells at p95 429 ms and maximum 431 ms
(sampled native RTT maximum 1.00 ms plus 90 ms configured delay), 100 conflicts
converging within 435 ms, 30 tab selections/reloads restoring the view within 80 ms
with one original handshake, and 20 recovery trials completing within 283 ms
without identity/history changes or duplicate revisions. All 100 locked drawing
attempts were rejected, and the fixed shell had zero scroll drift over 20 trials.
The optional real ten-minute retention step was skipped in this routine run;
the earlier elapsed observation remains historical evidence, not a new measurement.
