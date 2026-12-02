# Quickstart: Validation Guide for the Planned WSS Migration

**Status**: Local WSS validation and first authorized public deployment are implemented. The actual-origin production probe passed at fluffyvas.site; provider/physical-network/participant gates remain open. See [deployment evidence](../../docs/evidence/deployment-fluffyvas-site.md). Feature001 direct-transport evidence is historical.

## Prerequisites and configuration

- Node26.13.1/npm, existing pinned TypeScript/esbuild/Playwright; install from the resulting
  lockfile after implementation. No cloud account or paid provisioning is required.
- For public validation: an existing managed Linux host, suitable DNS hostname and public
  ports80/443, valid public TLS certificate, maintained clocks, and backup/snapshot/dump
  exclusions from [deployment.md](contracts/deployment.md). An absent host is a deployment
  prerequisite, not a reason to rent a server or bypass TLS automatically.
- The shared FluffyVas ID is `fmfhofkkagjlibaboiaelkjdjdndkfep`; confirm it on
  chrome://extensions. Set ALLOWED_EXTENSION_IDS to this exact ID for all computers.
  Preserve the checked-in public manifest key on upgrades; no wildcard or login is needed.
- SERVICE_ORIGIN is one real HTTPS origin, e.g. your existing service hostname. It contains
  no room identifier, invitation or credential. Both computers' production builds must use
  the same service. A placeholder/absent origin fails release packaging; CI receives this
  non-secret origin as a repository variable, not as an invitation-supplied URL.
- Server-only TLS_CERT_FILE, TLS_KEY_FILE, STATE_DIRECTORY and GRANT_KEY_FILE point to
  operator-prepared protected paths. init-key writes a new32-byte key to0600 file and
  never prints it; rerunning must not overwrite a live key silently.

## Local validation sequence

From the repository root:

```sh
npm ci
npm run typecheck
npm run test:unit
npm run test:server
npm run test:integration
npm run test:contract
npm run test:e2e
npm run test:upgrade
npm run test:packaging
npm run build --workspace server
npm run audit:server
npm run test:performance
```

`typecheck` checks shared, extension and server contexts. `test:server` uses real temporary
SQLite and service subprocess/TLS clients, including crash points. Browser suites start
an owned loopback private service fixture and compile only the private extension against
it. Test-only WS must never enter dist/extension or the public server entry. Stop fixtures
and remove disposable profiles/databases after each suite, including preconnected sockets.

The root `npm test` pipeline includes functional server/native/upgrade checks and
both package-policy audits. Run timing separately afterward. CI retains sanitized console
counts/timing/error enums only; no codes, frame bodies, traces, screenshots, HTML contexts,
profiles or storage dumps are uploaded.

`test:packaging` uses an explicitly non-contacted syntax origin in a removed `.test-build/package-policy` artifact. It does not create `dist/extension`, load a browser or assign a deployment endpoint. The actual configured origin remains absent. CI's optional production packaging step reads repository variable `SERVICE_ORIGIN` only when supplied.

Build/package checks with the actual configured origin:

```sh
npm run build
npm run check:build
npm run audit:extension
npm run build --workspace server
npm run audit:server
```

Expected: one exact production WSS origin; no application fetch, RTC/SDP/STUN/TURN/FV1,
offscreen assets/permission, remote code or probes. Existing optional page access remains
user-directed; no new service host permission is assumed. Server artifact contains only
its production entry/dependencies and no local plain-WS startup or raw diagnostics.

## Service start and certificate validation

The repository supplies these workspace scripts; operator prepares directories
and initial valid certificates separately under the deployment contract:

```sh
npm run init-key --workspace server -- --file /etc/fluffyvas/grant.key
npm run check-config --workspace server
npm run start --workspace server
```

Production runs through the supplied systemd service, not a root-owned interactive Node
process. check-config verifies paths, origin, extension IDs, SQLite settings/caps and
available TLS files without printing secrets or modifying room content. It cannot certify
an external provider's backup policy; record the operator's actual configuration check.
TLS renewals use the successful Certbot deploy hook and safe context reload.

Expected TLS tests: a trusted certificate succeeds; expired/untrusted/wrong-host endpoints
fail with locked UI. No ignore-certificate flag or WS downgrade. Local Node TLS tests may
trust a disposable test CA explicitly with normal hostname verification; this proves that
fixture, not public PKI. A real public-origin Chrome test remains required.

## End-to-end behavior

1. Install the production dist/extension on two computers, grant overlay access only to
   intended supported sites, and read the new service visibility/retention disclosure.
2. Creator chooses Create invitation and copies once through a chosen external method.
   The second installation pastes/joins; no reply handoff or creator approval. Wait for
   both to synchronize and show Connected. A server socket alone stays locked.
3. Close/reopen the creator popup before join: identical unexpired code/countdown must
   return. Test invalid/expired/used codes, self/third-member attempts and concurrent joins.
4. Draw from both, compare simultaneous conflicts and pending/shared confirmation. Pause
   partner application: acceptance stays pending. Repeated delivery cannot repaint twice.
5. Switch/reload tabs, scroll, drag every edge, resize/zoom and revoke site access. Room,
   drawing and local settings survive ordinary navigation; unauthorized pages stay unchanged.
6. Interrupt either connection while the service stays reachable; both leave ready state
   within proof expiry. Restore within the unchanged ten-minute window and recover the
   same room, members and confirmed drawing, with no unknown-effect replay or new invite.
7. Restart the full service and each full browser. Current state survives ordinary restart;
   fresh membership/state/proof precede editing. Lost/corrupt/expired state remains locked,
   without silent blank-room substitution. Initial join near invitation expiry has bounded
   separate synchronization, not an extended unjoined invitation.
8. Fill ordinary requests/output/admission work; explicit Leave still uses its reserved
   control route. Local authority clears even offline. Reachable service and partner clear
   under their acknowledgement deadlines; unacknowledged remote deletion stays unclaimed.
9. Observe storage failure and actual elapsed expiry, including restart after the deadline:
   no expired data is served/rendered; no old grant/invitation/result restores access.
10. Upgrade an actual active/pending legacy extension at the same identity/path: local
    preferences/sentinels survive; no old content/key is uploaded; stale writers cannot
    recreate v1 state. Repeated tests use only synthetic content.

Automated grant-generation regression checks additionally end a room, collect all its
prepare/end metadata, restart with the same signing key and roll wall time back into the
old grant's original interval. Both old commit and missing-room pre-commit end must fail,
without restoring that room or creating a new terminal record. A same-process rollback
must latch CLOCK_UNSAFE even with no room rows; correcting its clock cannot unlatch it.
Also restart with a cached prepare entry: repeating it must not re-sign/replace the old
grant or renew its deadline. A still-live committed room must resume with saved member
tokens and unchanged expiry despite the generation change; a stale optional grant must
not prevent its authenticated Leave. Fresh creation requires explicit action/new requestId.
These controlled-clock fault checks do not replace the actual elapsed retention run.

Detailed fault cases/counts and FR/SC mapping: [migration-validation.md](contracts/migration-validation.md).
Finite message/body definitions: [service](contracts/service-protocol.md),
[local runtime](contracts/extension-runtime.md), [data model](data-model.md).

## Actual evidence and publication boundary

```sh
npm run test:release
```

This includes a separately invoked real ten-minute elapsed retention observation; do
not shorten/advance the product clock and call it actual-time evidence. Record source
revision, browser/OS, host configuration, aggregate timings/counts, success/failure and
limits in new docs/evidence/server-connection.md (created by implementation). No real
support drawings, connection codes, addresses, certificates or secrets belong in reports.

Public acceptance includes two physical networks without a usable direct path and the
first-time pairing/status-comprehension trials from the spec. A localhost fixture is not
that observation. Record the changed-path AI security review and any remaining gaps.
The authorized public deployment is recorded in the deployment evidence. Scripted fixture upgrades do not replace the ten real upgrade/usability observations. The pinned legacy fixture adopts only the current public manifest key after building verified archived source, so it tests same-identity data migration; it does not demonstrate migration from a different unkeyed Chrome ID.


## Opt-in production WSS browser probe (T077)

After an existing authorized public host and normal trusted certificate are supplied,
configure its exact `SERVICE_ORIGIN` and server `ALLOWED_EXTENSION_IDS`. Keep the
production manifest key unchanged. Set `FV_PUBLIC_EXTENSION_IDS=fmfhofkkagjlibaboiaelkjdjdndkfep`.
The probe loads two copies from different absolute paths into clean profiles, verifies
they share this allowed ID, and exercises the production service. An unexpected ID fails;
the probe never generates keys or changes server permissions.

```sh
FV_PUBLIC_WSS=1 npm run test:public
```

Supply `SERVICE_ORIGIN` and `FV_PUBLIC_EXTENSION_IDS` in the environment beforehand.
`test:public` builds and audits `dist/extension`, then launches two disposable native
Chromium profiles using that production package, normal certificate verification and the
exact packaged endpoint. It exercises invitation, fresh two-member readiness, drawing
from both roles, confirmation and Leave. A local page fixture is used only to mount the
canvas; no local room service, endpoint replacement or production test hook is started.
Optional overlay permission on that fixture page does not add service host permission.
Missing/invalid inputs emit `PUBLIC_WSS_UNPERFORMED_MISSING_AUTHORIZED_INPUTS` and exit2
before building or contacting anything. The public project is excluded from local test
commands; direct discovery without opt-in reports a skip. No fallback is attempted.

CI can run it only through explicit workflow_dispatch input `validate_public_wss`, with
repository variables `SERVICE_ORIGIN` and `FV_PUBLIC_EXTENSION_IDS`. Missing inputs fail
that requested gate rather than skipping a requested run. Output remains sanitized;
profiles and browser artifacts are removed. This two-profile probe does not replace
T068 host/ACME verification, T069 two physical computers/networks or T070 real people.
The owner's missing-host answer still leaves the public execution unperformed.

Linux local/CI shared-proxy checks additionally require the nginx binary (`sudo apt-get install -y --no-install-recommends nginx`). The fixture uses disposable certificate files, local random ports and a private nginx prefix, never the installed production site configuration. It checks static content, HTTP redirects, WebSocket upgrade and rejected upstream hostname verification. macOS skips this Linux-specific check; the real public probe is now executable for the configured authorized service.
