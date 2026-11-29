# Server Connection Implementation Evidence

## Scope and current status

The WSS migration is in progress. T001–T015 cover workspace setup and the shared,
transport, storage and migration foundation. Room admission, paired presence, drawing,
worker/UI integration and release acceptance are not complete at this checkpoint.
The existing WebRTC product has not yet been replaced by a releasable WSS build.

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
