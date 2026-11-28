# Privacy, deletion and fault acceptance

Observed: 2026-11-28. All drawings and storage sentinels are synthetic. Reports omit
connection codes, addresses, certificates, session identifiers and canvas contents.

The native lifecycle integration tests and contract tests inspect extension JSON
and origin-private IndexedDB, including records before hydration. The verified cases
include Leave on both online installations, delayed runtime responses after Leave,
expiry, missing session/key, mismatched native identity, corrupt grid/counter/prepared
state, live clock rollback and atomic retention-write failure. Unsafe records cannot
produce a view. Delayed responses cannot recreate a cleared runtime cache. Native
certificate reuse across replacement preserves the original peer pins. A separate
native contract also closed and relaunched both complete Chromium processes with their
persisted disposable profiles, then proved original-key usability and confirmed-work
continuity through manual resume. This passed in bundled Chromium 159; stable-browser
and physical-device release observations remain separate.

An injected IndexedDB commit failure during Leave returns STORAGE_FAILED, keeps the
UI locked and does not falsely claim deletion. A second explicit Leave completes
deletion even after the first attempt cleared in-memory state. Installation identity,
bounded local admission metadata and unrelated JSON/IndexedDB records survive.
Optional replay-marker corruption/capacity cannot block credential deletion. Valid
unexpired markers are never evicted to admit new work; pairing fails closed at capacity.
Canceled provisional recovery invitations are consumed without advancing the guest's
authenticated generation, and cannot be reused to resurrect the exchange.

Only fresh, synchronized native contact renews session/key retention, together in one
transaction and capped by the certificate lifetime. Retry, code creation/import,
duplicates and replay attempts do not renew it. Real wall-clock expiry was also
observed for 601 seconds: both installations' session/key records were absent,
1,002 ms after the stored deadline. See `release.md` for its precise scope.

`audit-extension.mjs` rejects production console diagnostics, remote code/resources,
undeclared endpoints and private test probes. User errors contain fixed enum-based
copy rather than raw exceptions or remote data. The only retained end markers contain
bounded non-secret replay identifiers for at most ten minutes; installation identity
and rolling admission metadata are the documented non-content exceptions.

The popup explains addresses/discovery and external copies before consent. It clears
its managed output on cancellation/Leave; it cannot erase codes copied into a chat or
clipboard, control a malicious peer's copies, or immediately notify an unreachable
installation. That installation must expire locally or purge before next activation.
Storage abort/rollback tests do not assert physical secure erasure of browser files.
