# Migration and Fresh Validation Contract

All paths below describe work for implementation/tasks; they are not files created or
tests run by this planning command. Existing specification001 and its evidence remain
historical. No old passing test is relabelled as server acceptance.

## Preserve, replace and remove

| Existing path / responsibility | Migration |
| --- | --- |
| src/content/{main,bootstrap,shell,placement}.ts, shell.css | Preserve isolated mount, top-layer edges and position-only control; update local bootstrap version |
| src/background/{active-view,site-access,view-leases,preferences,preference-commands}.ts | Preserve native document/focus/site authority and local preferences; bind readiness to room coordinator |
| src/overlay/{render,input,pending,palette,movement,compact,status,bootstrap}.ts | Preserve Canvas/geometry/accessibility and recent cancellation/boundary fixes; adapt typed snapshots/room epochs and shared confirmation |
| src/background/{main,runtime-router,view-state}.ts | Own local room coordinator directly; remove offscreen context/senders; exact runtime registry2, current-state projection and reserved Leave |
| src/background/{coordinator-link,offscreen-owner}.ts and entire src/offscreen/ | Remove after worker coordinator replaces them; no invented offscreen purpose |
| src/protocol/{manual-codec,peer-validation,handshake,sequencer,follower,recovery,effects}.ts | Remove FV1/SDP and peer-authoritative transaction protocol; move necessary pure grid/hash validation into shared/ |
| src/protocol/{model,constants,connection,readiness,errors,message-window,runtime-client,runtime-validation}.ts | Split service/runtime types; adapt counters/leases/errors/caches to finite v2 registry |
| src/protocol/{grid,validation,clock,digests,runtime-digest}.ts | Reuse safe primitives selectively; replace old operation hash domains; keep HTTP isolated-world SHA fallback if still required |
| src/identity/{certificates,session-record,expiry,operations,replay-markers}.ts | Replace native key/certificate transaction storage with room journal, submitted-operation identity and expiry; no legacy auth reuse |
| src/popup/{main,copy,recovery,index.html}.ts/html | Invitation create/join/read/retry/cancel; preserve explicit Copy, intent fencing, state/action error lifetimes, reopened code restoration |

Final production contains no RTCPeerConnection/RTCCertificate, Cloudflare STUN/TURN,
SDP/FV1 exchange, manual resume or owner-led prepare/commit authority. Do not preserve a
hidden direct/relay fallback or ship a dual-authority runtime switch. The separate
service is a data-processing authority with explicit disclosure, not remote executable code.

## Legacy upgrade fence

Preserve the actual extension identity/unpacked path. Before any new room participation:

1. Upgrade IndexedDB fluffyvas-v1 to version2; do not hydrate or export the old session.
2. Atomically delete fixed obsolete keys session, sessionKey and replayMarkers. Convert
   valid local admission-window metadata without resetting it by popup close; unsafe
   records impose a bounded wait. Keep local installation metadata only as non-auth identity.
3. Preserve trusted chrome.storage.local preferences and unrelated JSON/IDB sentinels.
   Do not delete the whole database or serialize certificates/grids to migration diagnostics.
4. Write migration-complete only after successful purge. Failure locks participation
   with STORAGE_FAILED and a retryable local cleanup path.
5. Native database versionchange closes old handles; older version1 code cannot reopen a
   version2 database. Verify actual extension reload/update tears down the old worker/
   offscreen page. Do not rely on offscreen.closeDocument after removing its permission.
6. Explain fresh invitation and clear old output/pending material. No old grid, invitation,
   native key, fingerprint or installed identity becomes server credentials or new-room data.

Keep a pinned test-only legacy build from source3c41ef9 (plus provenance/hash) or reproduce
it from that revision in CI. Install it at the SAME disposable extension path as the new
build, establish synthetic old state, overwrite/reload to v2 and observe real teardown.
The fixture cannot ship in production. A schema-only fake migration is insufficient.

## Build and packaging

- Root package/lock becomes a private npm workspace with server/. Reuse existing pinned
  TS/esbuild/Node/Playwright; server alone depends on ws/@types/ws. Shared code has no
  Chrome, DOM, Node socket or filesystem side effects. Separate typechecking contexts.
- scripts/build.mjs drops offscreen entries, validates one required SERVICE_ORIGIN and
  emits its exact WSS CSP origin. No new broad host permission or remote code; optional
  HTTP/HTTPS overlay access stays user-directed. Preserve extension identity.
- scripts/check-build.mjs and audit-extension.mjs replace old no-WebSocket/single-STUN
  assertions with one fixed WSS constructor/endpoint, no application fetch/RTC/SDP/TURN,
  no plaintext production WS, no test hooks, no secret diagnostics, and exact resources/
  permissions. Browser-test the WSS route without adding service host permission.
- scripts/build-test-extension.mjs changes only a private build-time endpoint/transport
  fixture. Production has no runtime endpoint switch or test probe. No --ignore-certificate-
  errors flag or disabled validation can enter a release artifact.
- Build the server as its own ESM Node target; it never gets bundled into extension
  resources. Deploy its locked production dependencies and notices; no cloud SDK or app
  framework. Audit both server and extension artifacts independently.

## Required validation matrix

| Area / spec | Observable scenarios and required result |
| --- | --- |
| FR001–005 / SC001,007,010 | Single invitation/no return handoff; first eligible guest;20 concurrent-join races; self/third/cross-room denial; same invitation after popup reopen; unchanged expiry |
| Admission replay | Lost prepare/commit/join replies; same cached grant/deadline within issuing generation; old-generation cache rejected without re-signing; changed semantic request; Leave-before-commit; Leave -> marker GC -> empty-store restart with unchanged signing key and rolled-back clock -> old commit/pre-commit end rejected; same-process rollback latches despite no room rows and clock correction cannot clear it; later fresh prepare produces different locator; committed member tokens still resume; join/resume never initialize absent state |
| FR006–009 / SC002–004 | Both roles draw100 cells/s each; simultaneous different/same cells; <=2 submitted unconfirmed revisions; server acceptance remains pending until partner application; exact duplicates/old counters never repaint |
| Storage cuts | Fault before commit yields no acceptance; fault after commit before reply survives full process restart; accepted-unconfirmed work reconciles; no silent rollback/blank replacement or counter duplication |
| FR010–015 / SC002,006,009 | Reachable service with absent peer stays locked; late proof at4s expires by5s; one participant cannot renew retention; continuous drawing does not starve pinned-prefix proof; initial join near599s gets separate bounded sync |
| Recovery | New worker, whole browser and service process; same member authority with higher connectionAttempt; duplicate attempt on second socket denied; late messages/close/ACK from retired sockets powerless;30s total loop then explicit Retry |
| Protocol faults | Unknown/extra/duplicate fields, binary/oversized/deep input, wrong room/role/connection/counters, forged internal commands, bad digests and floods from a selected member; lock with explicit Retry and preserve unrelated rooms/page state |
| Malicious service/page | Invalid server frames cannot alter preferences, permissions, navigation, clipboard or arbitrary storage; host frames cannot claim popup/overlay identity or obtain credentials/canvas authority |
| FR016–019 / SC005 |30 tab/reload returns,20 scrolls, four edges, fast exits/diagonals, pointer cancel/focus loss, compact view, zoom/resize; local settings stay local; denied/revoked sites do not end room |
| FR020–026 / SC008 | Both online/offline Leave roles; clear/ack scopes, failed SQLite/IDB cleanup, timer/sleep/clock rollback, expiry while process stopped, hot-journal recovery; inspect before serving/hydration, no expired access/content |
| Control under pressure | Fill ordinary runtime requests, socket output and admission slots; reserved termination still reaches reducer without waiting for ACKs; end-record reservation cannot be exhausted by ordinary preparation |
| Deployment/TLS | Trusted cert accepted; untrusted/expired/wrong-host rejected; invalid cert reload keeps old context; no WS downgrade; all application operations use fixed WSS origin and bodies, no secrets in URLs/logs |
| FR027 / SC009 | Keyboard/accessibility controls; English text; users identify waiting/connected/recovering/service outage and next step without color-only cues |
| FR028 / SC010 |10 real upgrade trials, active/pending/corrupt old state, blocked migration, old writer after reload, same extension ID; prefs/sentinels preserved and zero legacy data uploaded |
| Capacity |8 room-slot bound, metadata reservations, disk cap, memory/descriptor/connection floods, slow consumer; fixed errors with bounded work and no eviction of healthy unrelated rooms |

Use node:test for shared/reducer/real SQLite tests; real service subprocess plus native
ws clients for TLS/socket/crash scenarios; Playwright persistent Chrome profiles for
actual runtime, UI, upgrade and whole-browser restarts. Keep the existing meaningful
input/placement/view-lease tests and rebind drawing/site-access/containment/accessibility
suites. Replace RTC/certificate/manual-pairing assertions rather than leave them passing
against an unused transport. Remove controlled-rtc/native-rtc-factory fixtures after new
private service faults cover their relevant behavior.

## Evidence and release gates

Routine CI runs typechecks, shared/unit, real SQLite/service integration, native contracts,
UI, independent production audits and THEN isolated performance. Retention has a separate
actual elapsed10-minute observation; no clock-advance substitute is labelled actual time.
Aggregate reports only, no trace/video/screenshot/profile/DOM/frame artifacts.

Local loopback WS tests cannot prove public WSS, DNS or two physical networks. Release
requires the selected self-managed host's TLS/backup/deletion configuration and an actual
two-computer run where both reach the service without a usable direct path. First-time
pairing and status-comprehension user observations remain measured criteria, not auto-
checked claims. AI network/security review is allowed under constitution4; record exact
source, paths, findings and limitations. A service escape, sensitive logging or false
readiness/deletion claim blocks release until corrected and reverified.
