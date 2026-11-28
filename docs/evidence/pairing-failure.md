# First-import failure diagnosis

Observed: 2026-11-29. Baseline source: `290695e` (application source inherited from
`994fbff`). All connection messages used for reproduction were freshly generated in
disposable profiles; no user-supplied code, addresses, SDP or credentials were retained.

## Report and reproduced defect

The user reported an initial Accept offer waiting and then displaying STALE_ATTEMPT;
subsequent imports of the same offer failed immediately. A cancelled or failed exchange
is deliberately marked against replay, so the repeated rejection is expected. The first
error must preserve the failure that actually ended that attempt.

The actual coordinator admitted a fresh offer and applied its native remote SDP. The
private fixture then injected the native failure callback followed by the adapter's
STALE_ATTEMPT cancellation result instead of finishing answer gathering. Before the fix,
both the first command result and authoritative error were STALE_ATTEMPT, overwriting
DIRECT_CONNECTION_FAILED. The reproduction failed its expected-result assertion.
This is a controlled callback/cancellation fault, not a reproduction of the user's
physical network or proof of why that particular native connection failed.

## Correction and affected-path review

`Coordinator.failPending` now retires the attempt epoch before closing native work and
records one bounded epoch/error pair. Offer/reply preparation uses that attempt's
recorded failure rather than the secondary abort error. Old work cannot run another
cleanup or overwrite the newer connection state. Explicit Leave/Cancel still fences
work with STALE_ATTEMPT, and subsequent imports of an ended offer remain rejected.

AI review covered initial create/import catches, native failed/close cancellation,
pending session/key cleanup authorization and replay-marker admission, plus unchanged
worker/offscreen error propagation and popup error ownership. The new state contains
only a local counter and an existing fixed error code; no connection material is added
to storage, logs or messages. No schema, endpoint, permission, transport security,
retention deadline or retry admission was relaxed. No unresolved finding is recorded
within this changed path.

Strict TypeScript and 14 native contract cases passed, including the new regression,
both manual handoffs, popup-to-offscreen routing, failed/repeated admission, original-key
recovery, provisional recovery cancellation and Leave fencing during key creation.
The new regression verifies the first result and state retain DIRECT_CONNECTION_FAILED,
storage is cleared and only the repeated import returns STALE_ATTEMPT.
All 50 unit and 8 integration cases also passed. The production build and resource
checks passed: 12 local assets, 403,754 JavaScript bytes and only the fixed Cloudflare
STUN endpoint. Strict unused-local/parameter and patch-whitespace checks passed.

A separate unchanged-production probe using two disposable profiles could not finish
local discovery within its runtime deadline and showed a local-channel interruption.
It does not establish Cloudflare reachability, the user's network failure cause or a
working two-physical-computer path. Use a fresh offer after updating/reloading both
installations. If discovery/direct connection still fails, its visible network outcome
must guide further diagnosis; a direct path is not guaranteed without TURN.
