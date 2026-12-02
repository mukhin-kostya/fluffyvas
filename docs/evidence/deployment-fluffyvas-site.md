# fluffyvas.site deployment — 2026-12-02

## Authorized scope and topology

The owner supplied an Ubuntu VDS and the domain `fluffyvas.site`, then explicitly
requested certificate issuance, HTTP-to-HTTPS migration of existing interview-preparation
files and backend deployment. No new hosting/domain purchase was performed by the agent.

- Public HTTPS origin: `https://fluffyvas.site`; exact WSS route: `/v2/socket`.
- nginx retains the existing `/srv/frontend-notes/current` static site and its security
  headers, while other port80 requests redirect308 to the fixed HTTPS hostname.
- Port80 also serves the Certbot webroot challenge path. No site downtime is needed for
  issuance/renewal. Certbot was registered without an email address; renewal timer is enabled.
- Node26.13.1 is installed from its official Linux x64 archive with SHA256 verification.
  The minimal Ubuntu image additionally required libatomic1.
- The backend runs as the dedicated unprivileged `fluffyvas` user under systemd,
  binding only127.0.0.1:8443 through LOCAL_TLS_PORT. SERVICE_ORIGIN remains the public origin.
- nginx uses TLS with upstream CA/hostname verification, no application logs, cache,
  temporary buffering or upstream retries. Room admission/token validation stays in Node.
- The initial allowed-origin list used the checkout-derived ID
  `cpmpgljgomkmgjammdlmcegdkbllkbag`. The owner subsequently requested a shared ID before
  installing the extensions; the follow-up below supersedes that initial configuration.

The first source anchor is `00e257bd688e06186e88cd27b1d91e8d56ebffe4`. Its nginx example
contained an unsupported HTTP directive; `nginx -t` rejected it before reload, and the
switch script restored the previous configuration. Removing that directive produced the
working configuration. An early public probe ran before the switch completed and failed
with no443 listener; this is retained as a failed prerequisite run, not a product pass.
The final source/template revision is recorded in the follow-up below.

## Observed checks

| Check | Actual result |
| --- | --- |
| DNS | Public A resolves to the supplied VDS; no conflicting AAAA was observed |
| Public certificate | Issued for fluffyvas.site, expires2027-03-02; normal client/browser trust, no bypass |
| Static content | All4 source files unchanged on disk and all4 downloaded through HTTPS match the original SHA256 values |
| HTTPS site |200, same content length and original static CSP/security headers |
| HTTP domain and old IP |308 to https://fluffyvas.site/ |
| Backend isolation | Listener127.0.0.1:8443; external connection to8443 rejected |
| Production extension | Exact real-origin build, build policy and extension audit passed |
| Public functional flow | Two clean native production profiles created/joined, completed fresh paired readiness, drew in both directions, confirmed and Left; passed twice, including after service restart |
| Termination | Read-only SQLite check found0 live rooms after synthetic Leave |
| Renewal | certbot renew --dry-run succeeded through the webroot without replacing the live certificate |
| Deploy hook | Real protected-pair publication, Node SIGHUP, exact-leaf loopback TLS confirmation and nginx test/reload succeeded |
| Restart | systemctl restart succeeded, grant key preserved; public functional flow passed afterward |
| nginx compatibility | Separate unprivileged Linux fixture with random ports passed static HTTPS, redirect, WSS upgrade and wrong-upstream-hostname rejection |
| Source checks | Four TypeScript contexts passed; local server run43 passed/4 Linux skips; server build/audit passed |

Only synthetic data was used in the public acceptance profiles. No invitation, token,
canvas, private key, frame body, browser profile or raw request log is stored in this report.
The private key remains on the host in protected paths. Root-only configuration backup
and static-file checksum manifest were retained for operator rollback; they contain no
application database or support drawing history.

## Verified host safeguards and limits

Ubuntu24.04LTS/x86_64; about1GiB RAM/10GiB disk, no swap, maintained NTP clock. Node's
systemd MemoryMax is512MiB, MemorySwapMax0, LimitCORE0, NoNewPrivileges enabled and no
ambient/bounding capabilities are needed for its unprivileged loopback port. State and
grant directories are0700 owned by fluffyvas; the grant file is0600. Service/renewal
configuration is root-owned0600; protected TLS files are root-owned0640/service-readable.

nginx also terminates application TLS: core dumps and swap were disabled for its unit;
current master/workers were verified with soft/hard core limits0 without stopping the
site. Application access/error logs and proxy temporary files are disabled. Node uses the
original lifetime writer lock and fixed diagnostics. Certificate rotation retains only
one previous protected generation for rollback.

The proxy's connections share Node's existing per-source opening budget. The configured
8-room safety cap is not a measured public-host throughput claim. The actual probe
establishes functional reachability for two profiles, not maximum concurrency/load.

## Remaining external observations

Provider backups/snapshots/hidden recovery history cannot be certified from guest SSH;
the owner must keep those disabled to satisfy the retention policy. The guest checks do
not prove provider-side exclusions. No physical two-computer/network, actual-participant
usability or ten real upgrade observations are claimed. Prior actual elapsed-retention
measurements remain tied to their recorded revisions, not this new host.

At initial deployment no extensions had been installed on the owner's computers.
The later owner-approved public manifest key removes per-computer ID registration;
see the shared-identity follow-up below. Physical-computer observations remain unperformed.

## Final source and regression results

Deployed source: **3673bfaf18aa10750e0c1a8a8d3c27353140da7f**. All8 production backend,
launcher, renewal and nginx template artifacts on the VDS match this checkout's SHA256
values; `/opt/fluffyvas/SOURCE_REVISION` records that revision. Temporary bootstrap and
smoke-test executables were removed after verification; the operator-only config backup
and static checksum manifest remain.

[Final Linux CI run46885945412](https://github.com/mukhin-kostya/fluffyvas/actions/runs/46885945412)
passed36 unit +47 service +1 authority integration +24 native contract +33 browser
functional +2 scripted upgrade +2 performance cases = **145 passed**, with no failures or
skips within those groups. All four TypeScript contexts and both package audits passed.
The47 service cases include the new real nginx verification and direct-to-loopback
launcher restart; the actual VDS also passed the nginx fixture as an unprivileged user.

The earlier `00e257b` CI run passed all46 service cases but failed one existing native
cancellation/confirmation UI case. Three focused local repeats passed and the final full
run passed all33 UI cases. No frontend code was changed by this deployment; the earlier
failure is retained as an intermittent observation, not represented as a fix or pass.

The public production probe passed twice on the actual endpoint, separately from CI.
The optional CI public/origin-specific/elapsed-retention steps were skipped and are not
represented as public evidence. Final CI measurements:20 interruptions maximum4055ms;
30 tab/reload trials maximum107ms;100 fixture drawing trials at100ms RTT/member with p95
accepted visibility upper bound429ms, maximum954ms, convergence1006ms, zero duplicate
revisions. These are CI fixture timings, not a measured capacity claim for this VDS.

Final external checks additionally rejected an unrelated WebSocket origin, confirmed the
internal port is externally closed, and verified all4 static HTTPS file hashes. A plain
native Chromium visit to the existing site returned200 with visible content, zero page
errors, zero failed resources and zero insecure requests. nginx, fluffyvas and certbot
units are active/enabled, and the final nginx configuration test passed. The working
public certificate and normal verification stayed enabled throughout testing.


## Shared extension ID follow-up — 2026-12-02

Before installing the extensions, the owner requested one common ID across computers.
The checked-in public manifest key now fixes **fmfhofkkagjlibaboiaelkjdjdndkfep**.
The protected service environment was atomically updated from the initial path-derived
ID to this single exact ID, after retaining a root-only configuration rollback copy.
The unprivileged configuration check and service restart passed; the grant signing key
was unchanged. No backend code, nginx configuration, certificate or static file changed.
The backend source anchor above remains accurate for the installed server code.

Observed validation for this change:

- All four TypeScript checks passed, as did production build policy, extension audit
  and the isolated packaging-policy check.
- All25 native contracts passed, including a new different-path test: same Chrome ID,
  distinct internal installation IDs, successful pairing and stable ID after restart.
- Both scripted same-identity legacy upgrades passed. Only fixture packaging adopts the
  public key after the archived source/tree check; this does not demonstrate migration
  between different Chrome IDs. The initial switch from an unkeyed package creates a
  new extension identity and does not automatically transfer its local state.
- The actual public WSS probe passed using two production-package copies in different
  absolute directories and clean profiles, normal browser TLS, invitation, drawing in
  both directions, confirmation and acknowledged Leave. No production test hooks.
- The old checkout-derived Origin and an unrelated web Origin failed to upgrade.
  The server has no wildcard; public package identity still does not authenticate rooms.

Physical-computer and real-participant observations remain separate open gates. The
private profiles and copied test packages were deleted; production `dist/extension`
remains built for `https://fluffyvas.site` with the shared ID.

## Short invitation deployment — 2026-12-02

Current backend source is **122912229510396dc219e8473f39864f12665137**. It replaces long
FV2 invitations with six uppercase letters/digits and five-minute waiting expiry. The
separate ten-minute established-room recovery policy is unchanged. Thirty installed
bundle/server/shared-source files match the protected release manifest; SOURCE_REVISION
was updated. Candidate validation, restart and normal loopback TLS passed, with the
existing grant key and fixed extension ID retained. Only code was backed up for rollback;
no application database was copied. The existing nginx site/certificate were unchanged.

The real public production probe passed short-code generation, remaining time<=300s,
lowercase input normalization, pairing, drawing both ways, confirmation and acknowledged
Leave. Final read-only room count was0; nginx/fluffyvas were active and the static HTTPS
site returned200. See the [changed-flow review and exact verification limits](short-invitation-codes.md).
Both clients must reload the rebuilt production package and create a fresh invitation;
old long codes are not accepted. No new physical or actual elapsed-retention claim is made.
