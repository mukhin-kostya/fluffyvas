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

The complete [GitHub run 46199075793](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46199075793)
passed on source `1b1a7670765681eed0f477b3cf209bb92a3612a2`: 50 unit, 8 integration,
63 native contract, 37 browser and 4 performance tests (162 total). The production
policy audit passed. The optional real ten-minute retention step was skipped.

A separate unchanged-production probe using two disposable profiles could not finish
local discovery within its runtime deadline and showed a local-channel interruption.
It does not establish Cloudflare reachability, the user's network failure cause or a
working two-physical-computer path. Use a fresh offer after updating/reloading both
installations. If discovery/direct connection still fails, its visible network outcome
must guide further diagnosis; a direct path is not guaranteed without TURN.

## Popup reopening correction

The user also reported Offer ready after returning from another page, with no code to
copy. The offscreen owner correctly retained the live invitation, but a new popup never
requested its existing output. A native browser regression reproduced the missing
offer after closing/reopening the popup, before the correction.

The finite local runtime registry now includes popup-only `pair.readCode` with an exact
empty payload and a bounded CodeResult. It reads the offscreen owner's current output;
it does not create an invitation, increment generation admission, extend a deadline,
persist popup fields, read the clipboard or broadcast material to views. Its code-scope
results retain existing terminal clearing and size limits. Overlay/shell/offscreen UI
impersonation and an overlay-sourced coordinator command are rejected by validation.

The reopened popup restores output only for its still-current pending exchange. Local
intent fencing discards a delayed read after Cancel/Leave, and popup expiry cannot start
a new read that revives cleared material. The regression verifies identical offer/reply
codes through two popup reopenings, successful native pairing, and no restored code after
connection or Leave. All values are synthetic and compared as booleans in assertions.

Affected-path AI review covered exact sender authority, the closed read/result schemas,
worker forwarding, offscreen invitation expiry, code-scope cleanup and popup intent
ownership. No storage or network destination, peer capability or permission was added.
TURN remains a separate deferred discussion at the user's request; this correction
does not claim to fix the reported physical-network connection failure.

Local validation passed 51 unit, 8 integration and all 12 affected pairing/recovery
browser cases. An earlier browser run had one isolated timeout in the existing
healthy-peer input case; its isolated rerun and the complete affected run passed.
After the final read-ownership refinement, all three reopened-code/Leave/Cancel/expiry
browser regressions passed again. Strict TypeScript including unused checks, patch
whitespace, production build/resource checks and the final policy audit passed:
12 local assets, 406,225 JavaScript bytes, one fixed STUN endpoint and no private bridge.
