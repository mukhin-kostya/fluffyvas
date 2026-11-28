# Foundation validation

Date: 2026-11-28. Scope: T006–T018; application pairing and drawing are not wired yet.

The foundation contains closed manual/peer/runtime schemas, bounded lexical and object
preflight, canonical binary digests, independent volatile number windows, serial atomic
IndexedDB records, native per-session certificates, worker-owned preferences, actual
native-Port sender authorization, a finite protocol-effect boundary and issuance-based
readiness. Protocol effects expose no page, clipboard, permission, navigation, preference,
arbitrary database-key or remote-URL command.

Executed validation:

- `npm run typecheck`: passed with strict TypeScript checks.
- `npm run test:unit`: 23 deterministic tests passed. Cases include all 14 peer types;
  unknown/extra/escaped duplicate fields; exact 16 KiB peer and 96 KiB paste boundaries;
  invalid cell/counter/role/session/generation input; accessor-free runtime traversal;
  all four manual bundle kinds and exact decoded-byte hashing; independent Python
  snapshot/operation digest vectors; altered duplicates and 64/128 digest windows;
  16-result and 256 KiB cache bounds; sensitive-response clearing; reserved Leave capacity;
  actual-sender/opening replay checks; eight authorized channels; unbound frame rejection;
  unknown outcomes without resubmission; serialized local preferences; stale/late pongs;
  sleep/rollback; correlated delayed status replies and explicit connection phases.
- `npm run test:contract`: two native Chromium tests passed. Fixed IndexedDB updates
  rolled back completely under injected before-write and before-commit failures. Session
  deletion preserved installation/admission metadata. A native `RTCCertificate` survived
  close/reopen and matched the SDP fingerprint of two newly created peer connections;
  a mismatching role was rejected. This is the certificate-persistence feasibility gate.
- `npm run test:e2e`: the existing unpacked-extension entry/load smoke check passed.

Native browser: Chrome for Testing 159.0.8154.6, Playwright 1.65.1, temporary isolated
profiles. No actual addresses, pairing messages, certificates or drawings are retained
in this report. Test-only native probes are excluded from the production extension.

Implementation reconciliation: local `SessionStatus.proofExpiresInMs` was added to
carry a bounded proof duration through correlated IPC. Every receiver measures from
its own request issuance; unsolicited events cannot renew permission to draw. This
refines truthful status without changing any of the 14 peer schemas or product scope.

Remaining acceptance: integrated pairing, native direct data exchange, durable drawing,
recovery, tab/view leases, page containment, performance and actual human/network release
observations belong to later tasks and are not claimed by this foundation checkpoint.
