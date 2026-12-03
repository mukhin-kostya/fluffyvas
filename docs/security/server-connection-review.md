# Server connection: changed-path AI security review

**Current convergence follow-up (2026-11-30)**: Phase9 corrects findings that supersede the earlier broad completion claims below. Local functional and isolated performance checks and all46 Linux service checks passed. The full Linux pipeline passed at `73b1e23`; see the final source/results section below. The earlier failed runs and corrections remain recorded. Public-host/network/participant gates remain unperformed. Earlier revision-specific results are retained as history.

Reviewed source: **`4ca457ffbc160c2e688158748855ced1743e24df`**, 2026-11-30 local date. This review covers the WSS migration from the feature001 transport, including shared schemas, service, worker/journal, native routing, canvas/UI, packaging and operational scripts. Review was performed by AI through source tracing, reproduced failures and affected tests. Human sign-off is not required. Public host safeguards and real-person usability are separate unperformed acceptance observations.

CI-only follow-up reviewed: `4537228129037b0b85b9bb7ec2fa9ed119b703e0`. Full checkout history makes the already-pinned legacy source available; the fixture and reporter expose only fixed missing-source/build codes. Production source is unchanged from the reviewed revision. Local type checking/two upgrades pass; the first Linux run's missing-history failure is explicitly retained in evidence.

## Result and limits

No unresolved release-blocking code finding was identified in the reviewed paths after the corrections below. This is bounded code/test evidence, not a guarantee against compromise, malicious operators or distributed network denial of service. Public release remains blocked by the missing host/origin, actual operating/TLS observations, two-computer/network acceptance and real-participant upgrade/usability observations recorded in [evidence](../evidence/server-connection.md).

The service is trusted to process drawing content and enforce membership. WSS protects transport to it; end-to-end secrecy from that service and verified human identity are not claimed. A participant may change valid canvas cells and end its own room. It may not control the other installation's page, preferences, permissions, clipboard, navigation or unrelated state. A hostile page may hide/remove its own DOM, but cannot gain an extension capability through that action.

## Boundary tracing

| Untrusted input | Validation and bounded ownership | Allowed effect and evidence |
| --- | --- | --- |
| Network TCP/TLS/HTTP/WSS | [TLS](../../server/src/tls.ts), [endpoint/Peer](../../server/src/socket.ts), [opening buckets](../../server/src/limits.ts): fixed route/subprotocol, exact allowed extension origins, normal TLS, raw/header/auth/socket/frame/fragment/pong/queue limits | Fixed404 or typed room protocol only. `socket`, `limits`, `capacity`, `control-pressure` and `terminal-output` service tests exercise the boundaries. Origin never substitutes for a token. |
| Service/member frame | [bounded primitives](../../shared/primitives.ts), [closed schemas](../../shared/service-schemas.ts), [canonical digests](../../shared/canonical.ts), [number windows](../../shared/window.ts) | Exact finite commands/cell arrays; unknown/extra/duplicate/prototype fields, unsafe numbers and invalid sequence/correlation fail before effects. `service-schemas`, `runtime-v2`, `wss-client` and real TLS contracts cover rejection and duplicate retention. |
| Invitation/grant/member token | [admission](../../server/src/admission.ts), [grants](../../server/src/grants.ts), [records](../../server/src/records.ts) | Single first eligible partner; independent private member tokens; current-generation MAC-bound grants; atomic consumed-create marker. Twenty actual simultaneous join races, end/GC/generation replay and semantic repeats passed. No account/person or global installation-ID authentication is inferred. |
| Draw/sync/presence | [drawing](../../server/src/drawing.ts), [presence](../../server/src/presence.ts), [room ownership](../../server/src/room.ts) | One revision order, one unconfirmed receipt/member and common applied confirmation. Both current connections answer a pinned-prefix round; lone/duplicate traffic cannot renew recovery. Integer exhaustion fails without wrapping. Replacement and late old-peer callbacks, process cuts and held acknowledgements are tested. |
| Service output at the extension | [WSS client](../../src/background/wss-client.ts), [coordinator](../../src/background/room-coordinator.ts), [journal](../../src/background/room-journal.ts), [operation reconciliation](../../src/background/room-operations.ts) | Validate before application; exact socket/attempt fencing before and after asynchronous persistence; no remote browser/settings dispatch. Malformed service frames require explicit Retry. Native containment tests preserve page DOM, URLs, unrelated storage, preferences, permissions, clipboard call count and window/tab counts. |
| Host page / native Port / embedded frame | [native router](../../src/background/room-runtime-router.ts), [active document](../../src/background/active-view.ts), [leases](../../src/background/view-leases.ts), [shell](../../src/content/shell.ts) | Actual Chrome sender/document plus one-use mount and expiring lease; only one current granted normal-window document. Shell writes position only. Page-created frames cannot bootstrap themselves. Hostile-page, permission, continuity, geometry and accessible-control tests passed. |
| Persisted browser/service state | [migration](../../src/identity/migration.ts), [database](../../src/identity/database.ts), [room records](../../src/identity/room-record.ts), [expiry](../../src/identity/room-expiry.ts), [SQLite](../../server/src/store.ts) | Fixed keys/SQL, exact validation, synchronous transactions, DELETE/EXTRA/secure_delete, bounded storage, no drawing history. Native IDB rollback/version fencing, same-path reload, corrupt metadata purge and killed-writer recovery passed. Old certificates/content never become WSS credentials. |
| Leave, failure or delayed result | [coordinator terminal fence](../../src/background/room-coordinator.ts), [service termination](../../server/src/room.ts), [window clearing](../../shared/window.ts), [pending input](../../src/overlay/input.ts) | Clear local authority first; authenticated independent control route; no stale result/old socket resurrection. Both-role deletion, full metadata, ordinary pressure, failed commit, offline scope, repeated failed-local Leave and late cancelled commit are tested. No remote deletion is claimed without acknowledgement. |

## Corrected findings

- **Invalid service-frame classification**: structural failures previously became INVALID_INPUT and triggered automatic reconnect. A reproduced native case showed the extension returning to Connected after rejecting a forged service command. Parse/schema failures now become PROTOCOL_VIOLATION before application effects and require explicit Retry. Unit and all four native containment cases pass.
- **False input confirmation across recovery**: a delayed view could skip the intermediate disconnected projection and let a newer peer revision satisfy an old input preview's confirmation condition. A failing unit case reproduced it. Input now retires the earlier submission/preview on room identity or connection-epoch change before observing the replacement snapshot; confirmation cannot cross that fence.
- **Independent manual Retry**: another member's resume previously dismissed the still-blocked member's Retry projection. Service and worker preserve each member's own durable barrier. A native two-profile regression and service replacement/presence checks pass.
- **Terminal pressure**: ordinary global exhaustion previously consumed control dispatch; queued duplicates/old canvas frames could interfere with terminal numbering. Separate bounded control dispatch and terminal queue replacement preserve spent numbers and remove content. Real TLS pressure and bounded-output regressions pass.
- **Returning document reinjection**: obsolete native disconnect delivery could suppress the restored normal-window shell. Bounded retries and a read-triggered reinjection always rediscover the currently authorized document; they cannot request permission or inject elsewhere. Native normal/non-normal focus and tab/reload trials pass.
- **Persisted counter inconsistency and TLS path ownership**: global head/counter totals now agree under exact persisted validation; exhausted integers cannot wrap. Supported production startup/reload verifies root-controlled certificate paths/ancestors, immutable pair resolution and restricted file ownership; app-replaceable paths fail. Real Linux certificate installation/renewal remains unobserved.

Two fixture defects were separately corrected: a two-second reader timeout raced its two-second heartbeat, and a legacy IndexedDB probe used version1 after migration. Their failures were retained as development findings, not counted as product acceptance. An actual unpacked upgrade must explicitly reload the package before restart; merely changing files and restarting can retain Chrome's old worker code cache. The upgrade fixture now performs that reload and waits for the worker's actual migration barrier.

## Packaging, operations and diagnostics

Production [build](../../scripts/build.mjs) requires an exact configured HTTPS origin and derives one WSS endpoint/CSP. It cannot accept a private test endpoint/plugins into `dist/extension`. Both package audits reject old transport/assets, application fetch/remote code, test hooks and raw logging. The isolated package-policy artifact uses an explicitly non-contacted syntax origin, is removed, and is not a deployment build.

The [Linux launcher](../../server/bin/start.sh) holds one inherited lifetime flock, rejects diagnostic-enabling environment variables and starts an unprivileged direct-TLS service. [Key initialization](../../server/src/init-key.ts) uses exclusive creation and restricted permissions; no key is printed or silently replaced. Startup creates a new volatile grant generation and purges before bind. Fatal/start/reload failures expose fixed codes. Root-controlled certificate generation publication and matching-pair reload retain the prior context on failure. The systemd unit contains memory/swap/core/write/capability limits. These files were reviewed; the supported launcher and root-protected temporary TLS inputs additionally passed all10 stages on the hosted Linux runner. Actual privileged ACME renewal, installed systemd settings and host exclusions still require T068 evidence.

Default [Node](../../scripts/safe-node-reporter.mjs) and [browser](../../scripts/safe-playwright-reporter.ts) reporters emit counters, numeric aggregates and fixed source locations only. Raw errors, assertion payloads and DOM are suppressed; browser output directories are removed and CI uploads no artifacts. Private builds/profiles/databases/TLS/process files are ignored and fixtures tear them down. Source searches found no generic browser-command forwarding or remote values inserted as executable HTML.

Local verification at this increment: 35 unit tests, 39 service tests, one local authority integration case, 19 full-run native contracts plus the focused failed-Leave case, 29 browser end-to-end cases, two scripted same-path upgrades, both package audits and isolated performance passed. One Linux-only competing-writer test was skipped on macOS. Actual-time retention remains the separately pinned 601,290ms observation detailed in evidence; it is not relabelled as a new run at this revision. Host backups/snapshots/swap/dumps, public PKI, real networks and participant comprehension remain unverified.

Linux launcher follow-up: the isolated fixture at `7926944` passed41 service cases without skips and all10 actual startup/lock/restart/grant/reload/end stages. Production code remains identical to the reviewed revision. A separate recovery observer timeout failed in that run; its observation window was aligned with the30-second contract while retaining the strict measured bound, and its focused local rerun passed. The complete final CI run at `77b3365ea439bd63b853dd27446b5404a36361a8` passed130 cases, including all41 Linux service cases, both scripted upgrades, package audits and isolated performance; see evidence. Production source is byte-identical to reviewed `4ca457f`. Optional actual-origin packaging/elapsed-retention steps were skipped and are not represented as passes.

## Phase9 follow-up review — 2026-11-30

Reviewed source: **`bb47cad9892bc1a2324aff59e4bd6ad4c579ce40`**. This review supersedes the
earlier broad no-finding claim for combinations identified by convergence F1–F6. It is
an AI source-trace review supported by the actual tests in the latest evidence section,
not human sign-off or a public-release authorization. Linux execution is pending.

- **Failure-hook containment (F1)**: untrusted member input and output congestion enter
  the existing finite parser/rate/queue gates. A failing peer is fenced before calling
  synchronous room hooks, so presence invalidation/notification cannot re-enqueue to the
  doomed socket or recurse into global storage shutdown. Real WSS/SQLite two-room
  output, invalid-input and flood cases pass; genuine store failures retain fail-closed
  global handling. This does not claim resilience to an external network-wide DoS.
- **Remote terminal cleanup (F2)**: the already-validated current room notification
  closes data/preparation sockets, increments the epoch and drops volatile authority,
  drawing, pending views, rounds and recovery before awaiting the bounded IDB purge.
  Purge failure is visible and locks new admission; service acknowledgement does not
  imply local storage clearing. Repeated local Leave retries fixed-key purge and keeps
  the independently known remote acknowledgement without reopening the ended room.
  Both-role real worker/overlay tests verify no retained/rendered canvas after failure.
- **Intent ownership (F3)**: Retry is excluded while Leave/preparation owns the intent;
  asynchronous journal values are checked before assignment. Epoch-owned connection
  cleanup cannot unlock a newer attempt, and old timer failures cannot overwrite a
  terminal epoch. Held preparation, duplicate Retry and journal Leave tests pass. The
  existing admission and operation identities still provide durable deduplication.
- **Status provenance (F4)**: the new PARTNER_UNAVAILABLE value is an explicit member of
  the same closed enum, never a free-form reason or a new privileged command. Service
  absence notifications and negative presence responses stay subject to current room,
  schema/phase/number checks. Input feedback has separate lifetime from transport
  feedback; fresh authoritative state/termination retires obsolete errors. Native
  popup/overlay tests verify the distinctions and accessible next actions. Connected
  still requires the same issuance-bound paired proof, not this informational code.
- **TLS renewal (F5)**: `readTls` centralizes hostname/date/key checks for startup and
  SIGHUP; `setSecureContext` executes only after successful validation. Root-controlled
  lineage/hostname configuration and atomic pair publication prevent an unrelated
  Certbot renewal from silently replacing the selected domain. One prior pair remains
  for operator rollback because a delivered signal is not application acknowledgement.
  Local wrong-host/controlled-time/retained-context checks pass. Linux temporary-root
  hook and real-process SIGHUP tests await CI; actual ACME/host configuration remains
  T068, with ordinary Chrome verification always enabled.
- **Production probe and diagnostics (F6)**: the runner requires explicit opt-in,
  a valid fixed origin and exact pre-existing extension IDs before building or opening
  sockets. It uses the audited production output, no endpoint substitution/test hooks,
  no new service permissions and no TLS bypass. The page fixture only mounts canvas.
  Reporter output stays aggregate; disposable profiles/artifacts are removed and
  teardown attempts normal Leave after failure. Production audit now explicitly rejects
  the private popup feedback and room harness names. Missing-input tests pass. No live
  public execution or real-person acceptance is claimed.

No additional capability escape, unvalidated privileged path, sensitive diagnostic
output or false positive readiness was identified in these reviewed changes. Verification
limits and the pending Linux/public gates are explicit; the earlier old-source tests
are not substituted for the new regressions. See the evidence for counts and timing.


Linux follow-up at `bb47cad`:45/46 service checks passed, including the three new
real-process TLS reload checks and the ten launcher stages. The renewal-hook check
failed and prevented the remaining CI stages from running. The source of OpenSSL3.0
[`x509.c`](https://github.com/openssl/openssl/blob/openssl-3.0.13/apps/x509.c#L988)
shows that `x509 -noout -checkhost` discards the check result and exits0; local
OpenSSL3.6 instead rejected the mismatch. The hook now uses
[`verify` hostname/purpose verification](https://docs.openssl.org/3.0/man1/openssl-verification-options/)
with the local candidate as an explicit partial-chain trust anchor for this prepublication
check only. This is not a browser trust override. Normal Chrome PKI and Node hostname/date
validation stay enabled. The failed run remains recorded; repeat Linux verification is
required before T076 closes.


Second CI follow-up at `ad32b14`: all46 Linux service checks passed, including the
7 root-protected hook,3 SIGHUP and10 launcher checks. Its browser contract failure
exposed a separate terminal-queue race, rather than a TLS failure. Both-role native
IDB gates now reproduce that race. The coordinator's current-connection check permits
already received validated frames to complete until WssClient retires after its queue;
this prevents losing a queued room.ended when an earlier IDB update awaits completion.
Actual socket usability remains mandatory for readiness, new proof requests, outgoing
applied acknowledgements and drawing admission. The epoch/client identity checks remain
unchanged. Deterministic tests verify drawing stays locked while the received queue is
held across close; both roles then expose purge failure and clear on repeated Leave.
These changes require the new final CI run; earlier failed runs remain evidence of
findings and are not represented as passes.


Status follow-up after `802ce66`: a focused native test reproduced an ordinary
partner-absence notification replacing the primary protocol error while explicit Retry
was still required. The service now emits no replacement absence cause for a member
with a manual-retry barrier, and negative presence results preserve that barrier/cause
in the worker. A native assertion checks that the original invalid-message explanation
remains readable until Retry; the ordinary absent-partner versus service-down cases
remain separate. This is within T075, not a new capability or product behavior.


## Final Phase9 source and verification

Reviewed and verified source: **`73b1e23f0f6bd6efa85d8fb6f28c85daaad2e949`**.
[Linux CI run46367047847](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46367047847)
completed successfully on Ubuntu24.04 with Node26.13.1 and native Chromium159.0.8154.6.
The full functional pipeline and isolated timing passed at this exact source:
36 unit +46 service +1 authority integration +24 native contract +33 browser functional
+2 scripted upgrade +2 isolated performance cases = **144 passed**, zero failures/skips
within those groups. Both package-policy audits and all four TypeScript contexts passed.

The Linux service results include7 root-protected renewal-hook checks,3 real-process
TLS replacement checks and10 launcher stages. Both-role delayed-IDB/closed-socket
termination regressions and the primary-protocol-error retention assertion passed in
the full native run. Final interruption recovery maximum3523ms;30 tab/reload trials
maximum95ms;100 drawing trials at100ms RTT/member had p95 accepted-visibility upper
bound196ms, maximum224ms, maximum convergence316ms and zero duplicate revisions.
These are fixture observations, not a throughput or usability claim for a public host.

T072–T077 are complete. The follow-up AI review traced the final terminal queue guard
and primary-error preservation through the existing current-client/epoch/schema gates;
actual socket usability still controls all new sending/readiness/drawing. No additional
release-blocking code finding was identified in this bounded review. The previous two
failed runs and superseded/cancelled `802ce66` run are not represented as successes.

Optional actual-origin packaging, public WSS acceptance and the separate elapsed-retention
step were skipped in this push run. No configured production endpoint, public certificate,
actual host, physical two-computer test or participant observation is claimed. The earlier
elapsed-retention observation remains tied to its original source. T062/T065/T066 and
T068/T069/T070 remain unchecked; there is no supplied host and no deployment/purchase.
Subsequent evidence/task-status commits change documentation only; the reviewed source
above identifies the implementation verified by this run.

## Shared-host deployment review — 2026-12-02

Reviewed server-only LOCAL_TLS_PORT validation, loopback binding, nginx exact-route
configuration and shared renewal wrapper. The public origin remains fixed; neither
participants nor pages can select the internal port. TLS is retained on both hops with
upstream CA/hostname checks, and Origin/subprotocol/token checks still reach the existing
Node endpoint. Forwarded addresses are not trusted as identity/rate-limit keys; the
original source budget instead aggregates proxy traffic. No application HTTP command
path or plaintext fallback was added.

The existing static root and its CSP/content are preserved. Application request logs,
cache, temporary buffering and automatic upstream retries are disabled. The root-owned
renewal wrapper invokes the existing candidate/lineage checks, confirms the exact leaf
presented by Node under ordinary TLS verification, then validates/reloads nginx. Existing
pair rollback and failed-context retention remain available. nginx, as another TLS
terminator, now has core/swap restrictions as well as Node.

The real public Chrome probe passed before/after service restart and all4 static HTTPS
file hashes match their original values. A disposable unprivileged Linux nginx test
passed verified WSS/static/redirect paths and rejected a wrong upstream certificate
hostname. The initial unsupported nginx directive was caught by configuration validation
before switch and removed; it is not represented as a successful validation. See
[host evidence](../evidence/deployment-fluffyvas-site.md). Provider snapshot/history and
actual physical-network/participant gates remain unverified; this is bounded AI/source/
execution evidence, not a blanket release certification.

Final reviewed/deployed source: `3673bfaf18aa10750e0c1a8a8d3c27353140da7f`.
The full145-case Linux run and actual-origin public probe passed, including denied
upstream hostname verification and unrelated-origin rejection. All8 deployed artifacts
match the reviewed files. No plaintext hop, broad extension-origin wildcard, application
logging or page-control capability was introduced. nginx/Node core and swap limits were
verified live. Provider snapshot/history and physical participant observations remain
outside the verified scope; this does not certify those remaining gates.


## Shared unpacked identity — 2026-12-02

The owner explicitly requested one extension ID before installing the extensions. A
public RSA SPKI key in `extension/manifest.json` now pins
`fmfhofkkagjlibaboiaelkjdjdndkfep`; production packaging checks the source key, valid DER
and expected Chrome ID. No private signing material is shipped or committed. This is
public unpacked-package identity, not proof of the caller or participant authentication.
The deployed Origin allowlist contains only this ID; invitation/member capabilities,
message validation, page isolation and normal TLS verification are unchanged.

A native contract loads two separate absolute package paths in clean profiles, observes
the same Chrome ID and distinct internal installation IDs, and pairs them. The real WSS
production probe also loads different paths and passed invitation, drawing both ways,
confirmation and acknowledged Leave. The old checkout-derived Origin and an unrelated
web Origin were rejected after the protected configuration update. The grant key was
preserved. Same-identity legacy fixtures adopt only this public packaging key after the
archived source/tree check; this is not evidence that local state migrates from a
previously unkeyed Chrome ID. That initial ID change is documented explicitly.

## Six-character invitations — 2026-12-02

Source **122912229510396dc219e8473f39864f12665137** replaces the invitation format and
waiting expiry, retaining independent member tokens and page/canvas capability limits.
The [changed-flow AI review](../evidence/short-invitation-codes.md) records source patch,
cryptographic sampling, collision/replay handling, five-minute expiry, backward stored
record handling, lower entropy and the shared prepare/join guessing budget. The
creation-collision oracle is explicitly budgeted alongside joining. Local automated
checks and the actual production WSS flow passed; Linux-only fixture skips, absent new
CI evidence and outstanding real-participant/provider observations remain explicit.

## Direct site permission repair — 2026-12-02

Reviewed source: base `a65be7a` plus stable implementation/test patch
`78c2de396bfe849c2bc23d7909ca532a23eda87b` (extension manifest, build policy, src and tests).
This review accompanies the commit introducing the repair. The user reported Connected
with no visible result from Allow on this site.

The previous worker called addHostAccessRequest, which does not activate optional host
permissions or return a grant decision. The popup now calls permissions.request for the
locally displayed origin synchronously in its trusted button click, before awaits or a
runtime round trip. Denial/API failure remains visible across polling and is cleared by
an authoritative granted state. The room remains connected. Ordinary unsupported pages
and missing targets keep the button disabled with a next action.

The added activeTab permission is used to discover only the explicitly invoked current
HTTP(S) tab's origin without the broad tabs permission. Its temporary capability alone
does not enable integration: SiteAccess discovery still requires persistent optional
host permission before executing even the document-identity probe and mounting content.
The worker's empty-payload site.requestAccess only verifies/mounts; it cannot grant
permission. Sender authorization, native document/lease fencing and the finite peer
schemas remain in force. The popup discards path/title, keeps the origin only in its
own lifetime, uses textContent and never includes it in service messages/storage/logs.
No peer-controlled origin or browser-operation relay was introduced. Manifest/build
checks require exactly storage, scripting, activeTab and the two optional HTTP(S) hosts.

References: [Chrome permissions API](https://developer.chrome.com/docs/extensions/reference/api/permissions)
and [activeTab scope](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab).
Chrome grants browser capabilities; application containment still limits their effects
to the overlay and defined session behavior. No canvas-only browser sandbox is claimed.

Verification: all four TypeScript contexts,38 unit cases, the full35-case browser run,
both same-identity upgrades and the production package audit passed. The three focused
site-access cases passed again after adding authoritative error clearing. The initial
contract run passed24 cases and exposed assumptions in the updated permission fixture:
it compared a broad preapproval pattern instead of the exact granted origin, and its
normal popup-as-tab documents accumulated across browser restarts. The fixture now
checks the exact origin and replaces restored artificial popup tabs. The focused
remaining contract passed all20 interruptions, including five whole-browser restarts,
with maximum3852ms recovery, zero new rooms and zero lost revisions. No failing full
contract run is relabelled as a fresh full-run pass.

Tests now invoke the native toolbar popup through CDP and click the actual application
button to activate optional access. Chrome's management API preapproves the dialog only
in disposable profiles; it no longer bypasses the app's permission activation. Denial
and API-error cases inject a native API result to verify feedback/retry and no room loss;
acceptance exercises the real permissions API. Temporary access alone, unrelated-site
exclusion, protected pages, revocation/regrant and drawing containment are covered.
Test-only CDP flags and probes are absent from production bundles.

The actual public WSS probe passed using the audited production package in two separate
paths/profiles: six-character invitation, Connected, native popup Allow on both sides,
visible canvases, drawing both ways, confirmation and acknowledged Leave. Production
output is rebuilt for https://fluffyvas.site with the existing shared ID. This is native
Chromium automation with preapproved permission dialogs, not a human Windows observation.
The backend deployment remains the separately recorded short-invitation revision.

## Popup owning-window selection — 2026-12-02

Reviewed change against `4f351a0`: popup permission discovery uses its own normal window
via windows.getCurrent without requiring that window's focused flag. Incognito and
non-normal windows remain excluded. Background focused-document and persistent-host
permission checks are unchanged; no remote/runtime input chooses a target or grants
access. A stale installed manifest missing activeTab now gets a specific reload hint.
A regression reproduced rejection of an unfocused owning normal window before the fix;
41 unit cases, four native site-access cases, TypeScript checks and the public WSS
production probe passed. Actual Windows behavior remains unobserved here. The owner
requested immediate publication so they can perform that local Windows check.

## Local canvas visibility and square frame — 2026-12-03

Reviewed source: base `44f1afb` plus implementation/test patch
`084fc6e7d67b88778e7634b4c09c2f55d2f44504` over shared, src and tests.
The owner requested a top-level canvas switch, joined square drag edges, no overlay
branding/Leave, and specifically no hidden canvas reappearing after focus changes.

Only authenticated popup contexts can call the exact canvas.visibility.read/set schemas.
The latter accepts one Boolean and no destination, storage key, room or browser operation.
The fixed trusted-local canvasEnabled key is separate from position/color and room data;
it is never sent over WSS. Missing data preserves the existing true default. Serialized
writes publish the in-memory value only after storage acknowledgement. Failed writes
retain the prior value; corrupt/unreadable display settings fail hidden without blocking
room recovery or popup Leave. Pending UI state is labeled Saving and rolls back on error.

SiteAccess.current and every forced/automatic inject path enforce the enabled predicate.
Disabling revokes native shell/child leases and closes the old frame; focus, tab, reload,
view-read and retry paths cannot bypass the gate. Permission status can still be read
without injecting a document probe while hidden. Re-enabling requires the same focused
normal window, persistent site grant and native document identity. Position and canvas
content are retained independently. Leave is now popup-only in both UI and authorization.
The joined frame remains inside the owned shadow root; transparent edge hit areas cover
corners and preserve trusted pointer capture/keyboard movement. No page content is read
or changed beyond the existing overlay mount/placement boundary.

Before publication:45 unit cases, all four TypeScript contexts, production build/audit,
two new native visibility cases and six placement/accessibility cases passed. The main
regression observed Off through repeated focus/tab changes, page reload and a whole
browser restart, then restored the confirmed drawing without replacing the room. Partner
visibility remained independent. Corrupt display settings did not prevent popup Leave.
A checkbox pending-state issue found during the first run was corrected and both new
cases passed afterward. Square/joined geometry and popup layout were visually checked
using blank synthetic data; temporary screenshots/profiles were deleted.

The owner requested prompt publication before broader follow-up testing. The additional
corner-drag assertions and wider suite are not represented here as already completed.
No physical Windows or real-participant observation is claimed. Backend transport and
server-managed retention are outside this client-only change.

Post-publication follow-up on `9a06041`: all38 E2E cases passed, including every edge
and joined-corner drag, visibility persistence and corrupt-setting recovery. All25
contract cases and both upgrade cases passed; the20 interruption scenario preserved
room/drawing identity with maximum observed recovery4042ms. Type checking across all
four contexts and packaging/build policy checks passed. These checks use synthetic
browser profiles, not a physical Windows machine.

The audited production build also passed the opt-in public WSS scenario against
`https://fluffyvas.site` in two clean Chromium profiles with the fixed extension ID.
It paired, drew in both directions, hid the owner's view without leaving, accepted a
partner's confirmed blue pixel while hidden, restored that pixel when enabled again,
and ended the synthetic room through popup Leave with deletion acknowledgement.
Production build/policy/audit passed with10 assets,285758 JavaScript bytes and one
fixed WSS endpoint. Temporary browser profiles/packages were removed by the fixture.
