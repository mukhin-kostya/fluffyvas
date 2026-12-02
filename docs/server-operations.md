# Server operations

Public deployment requires an authorized existing Linux host, DNS and certificate inputs. These instructions create no resources. The current authorized deployment at `fluffyvas.site` is recorded in the deployment evidence. Use Ubuntu 24.04 LTS, Node 26.13.1 (including libatomic1 on minimal images), a maintained clock, cgroup v2 and Linux util-linux flock. An unreachable host/NAT is not made public automatically. Allow existing public TCP443 to the service and TCP80 for Certbot standalone ACME challenges. Application HTTP paths return 404; there is no health/content API.

Run as a dedicated unprivileged `fluffyvas` user/group. Install the repository and pinned dependencies under `/opt/fluffyvas`, build the server, and install the reviewed systemd unit from `server/deploy/fluffyvas.service`. Keep code and unit files operator-owned. Configure the actual Node binary through the unit PATH. All supported starts use `server/bin/start.sh`, holding the same exclusive lifetime `.writer.lock` in state. Do not run `dist/main.js` directly, cluster, or launch another database writer.

Create `/var/lib/fluffyvas` and a separate grant-key directory owned by the service user, mode0700. The signing key is a 32-byte0600 file created once using:

```sh
npm run init-key --workspace server -- --file /etc/fluffyvas/keys/grant.key
```

Run that command as the service user after preparing its private directory. An existing file is never overwritten. Do not print/copy keys into logs or environment values. A deliberate rotation invalidates outstanding creation grants; established member tokens and original room deadlines remain independent.

The root-owned protected `/etc/fluffyvas/service.env` must contain exact deployment values for `SERVICE_ORIGIN`, `TLS_CERT_FILE`, `TLS_KEY_FILE`, `STATE_DIRECTORY`, `GRANT_KEY_FILE` and `ALLOWED_EXTENSION_IDS`. Use `/var/lib/fluffyvas` for state. Use TLS files `.../tls/current/cert.pem` and `.../tls/current/key.pem` in the same immutable generation directory, root-owned0640 and group-readable by the service. Its parent must be root-owned without group/other write access. Grant files belong in the separate private keys directory. No credentials belong in SERVICE_ORIGIN. For the shared FluffyVas build set `ALLOWED_EXTENSION_IDS=fmfhofkkagjlibaboiaelkjdjdndkfep` once for all computers. The service supports one to16 exact IDs without wildcards; Origin checks supplement member authentication, never replace it. Keep the public manifest key unchanged on future upgrades. The initial switch from an unkeyed package changes its Chrome identity and does not migrate local state.

Use Certbot certonly/standalone for the chosen domain. Install `server/deploy/cert-renew-hook.sh` as a root-owned successful deploy hook after preparing `/etc/fluffyvas/tls`, root-owned0750 with the service group. Prepare root-owned0600 `/etc/fluffyvas/tls/renewal.env` with `TLS_RENEW_LINEAGE` equal to the exact Certbot lineage path and `TLS_RENEW_HOST` equal to the SERVICE_ORIGIN hostname. The hook ignores other lineages, validates hostname, both validity dates and matching public keys before publication, publishes an immutable pair through an atomic directory pointer and signals SIGHUP. The service resolves that pointer once for both reads and validates the pair before replacing its TLS context. Failed reload emits `TLS_RELOAD_FAILED` and preserves the current context. One previous validated generation is retained through the root-controlled `previous` pointer for rollback; older generations are removed on the next successful rotation. A delivered SIGHUP is not a reload acknowledgement. After rotation, verify a new normal-TLS client handshake and monitor the fixed reload error; if necessary restore `current` to the known-good `previous` generation and signal again. Monitor expiry separately. Never disable certificate verification or downgrade to WS.

Before starting:

```sh
npm run build --workspace server
npm run audit:server
npm run check-config --workspace server
npm run start --workspace server
```

Run check/start with the protected configuration loaded as the service user. check-config checks Linux/user/path ownership, certificate hostname/validity/matching pair, grant permissions and effective SQLite settings using a removed scratch database. It never opens/modifies the live room database. The startup initializes a fresh volatile grant generation and purges/validates durable records before binding. Success emits fixed `CONFIG_OK`/`SERVICE_READY`; failures expose fixed codes without raw errors. SIGTERM rejects new work and closes sockets; a crash loses presence, not committed drawing. A new process requires fresh synchronization and paired proof.

Verify on the actual host: MemoryMax512MiB, MemorySwapMax0, descriptor/task limits, unprivileged UID, CAP_NET_BIND_SERVICE only, NoNewPrivileges and restricted writes. Disable service dumps and systemd-coredump storage (`Storage=none`, `ProcessSizeMax=0`). Exclude the entire state directory and process memory from backups, provider/VM/volume/COW snapshots, hibernation, swap and support bundles. If unavoidable provider history exists, this placement does not meet the deletion contract. Do not enable inspector, heap snapshots, diagnostic reports or TLS key logging. These are operator observations, not facts certified by repository tests.

The service caps rooms/reservations at8, ordinary sockets at32, control sockets at8, raw connections at64, frames at16KiB, output/input queues at32/512KiB and SQLite at16MiB. Detailed budgets are authoritative in [deployment contract](../specs/002-server-connection/contracts/deployment.md). These safety caps are not measured host throughput. Observe CPU/memory/latency with synthetic data before release. Ordinary exhaustion must not consume reserved Leave dispatch. Do not log addresses, room/member IDs, frames, invitations, credentials, SQL or pixels.

Healthy expiry sweeps run every second and before effects/reads. Storage failures lock access and retry cleanup at2/4/8/16/30 seconds; exhausted retries need operator action. Repair disk/permissions/clock without copying content-bearing databases into diagnostics. Restart with a maintained clock after CLOCK_UNSAFE; correcting wall time cannot unlatch the same process. Avoid manual historical restoration: expired/ended data must never return. Logical SQLite deletion/page scrubbing does not promise forensic erasure or remove external clipboard/message copies.

Before public acceptance, record actual public TLS/renewal, host safeguards/restart/deletion, and two physical computers/networks using normal Chrome trust. Local fixtures do not satisfy those gates. See [evidence](evidence/server-connection.md).

## Sharing HTTPS with an existing static site

When the authorized host already serves static files, use
`server/deploy/nginx-shared.conf.example` as the reviewed starting point. Replace its
hostname and existing site root without copying/changing site content. Keep an
operator-only backup of the prior nginx configuration and record file checksums before
switching. Validate `nginx -t` before every graceful reload. Port80 serves only ACME
webroot challenges and redirects other requests to the fixed HTTPS hostname; port443
continues serving the existing site and routes only exact `/v2/socket` to the backend.

Set `LOCAL_TLS_PORT=8443` in the protected service environment while leaving
`SERVICE_ORIGIN=https://<actual-hostname>` unchanged. This optional server-only setting
accepts only canonical ports1024–65535 and binds Node exclusively to127.0.0.1. Without
it, the original direct-TLS public binding is retained. The proxy uses another TLS
connection with upstream CA/hostname verification enabled; it never creates a plain-WS
hop. Do not expose8443 publicly, disable upstream verification, cache/buffer application
traffic or add access/error logs containing app traffic. The nginx example preserves
WebSocket Origin/subprotocol and disables retries; room authentication stays in Node.
Node treats the proxy as one source for its existing opening budget, so this topology
conservatively shares that budget across users rather than trusting client-supplied
forwarding headers. Public capacity must still be measured on the host.

Use Certbot webroot at `/var/lib/letsencrypt` for this layout so issuance/renewal does not
stop the static site. Install `cert-renew-shared-hook.sh` beside `cert-renew-hook.sh`, both
root-owned/non-app-writable, and register only the shared wrapper as the Certbot deploy
hook. The base hook publishes the validated protected pair and signals Node. The wrapper
waits for the loopback TLS listener to present that exact leaf certificate under normal
CA/hostname verification before testing/reloading nginx. Failed confirmation leaves the
active nginx context intact. The wrapper assumes the example's fixed internal port8443.
Retain normal certificate-expiry monitoring and the previous-generation rollback path.

In the shared layout, nginx also handles decrypted application traffic. Disable core dumps and swap for nginx as well as Node; apply persistent systemd limits and verify the running master/workers inherit them. Disable nginx application access/error logs and proxy temporary files, and exclude all application state from provider backups/snapshots. Guest checks cannot prove a provider has disabled hidden recovery history.
