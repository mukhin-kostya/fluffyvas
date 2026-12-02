# Self-Hosted Deployment and Operating Contract

## Selected placement and budget

The owner chose self-hosting (B) on2026-11-29. Use one existing operator-controlled
Linux host (Ubuntu24.04LTS baseline), a maintained clock, local persistent storage and
an existing public DNS hostname. TCP443 must reach the Node service and TCP80 must be
available for the selected ACME HTTP challenge. A host behind an unreachable NAT is not
made public by this application. No free VPS, domain, static IP, paid subscription,
Cloudflare service, tunnel or provider snapshot policy is assumed.

These are deployment inputs, not unresolved protocol choices. If absent, build/test
locally and leave public deployment unavailable. Do not purchase infrastructure or
silently weaken TLS/retention. Existing electricity/bandwidth/administration remain
operator costs; the plan introduces no managed-platform recurring charge.

## Process and TLS

One Node26.13.1 process serves HTTPS/WSS directly, with server-only ws8.23.1 and native
SQLite. No cluster, second writer, proxy, Caddy, Redis, ORM or cloud SDK. Only `/v2/socket`
upgrades are accepted; application HTTP routes return fixed404 and carry no room API.

Required configuration: SERVICE_ORIGIN (one HTTPS origin, no userinfo/path/query/fragment),
TLS_CERT_FILE, TLS_KEY_FILE, STATE_DIRECTORY, GRANT_KEY_FILE and ALLOWED_EXTENSION_IDS.
Secret grant key is32 random
bytes stored in a service-user-owned0600 file under a restricted traversable parent,
never output to terminal or committed. TLS cert/key copies are root-owned with restricted
service-group read access (0640), so the app can read but cannot replace them. TLS files
are a validated matching certificate/key pair. The extension build takes the same origin
and derives its sole WSS origin; a missing/placeholder origin fails production builds.
Owner-approved identity update (2026-12-02, before real installation): the checked-in
public manifest key fixes ID `fmfhofkkagjlibaboiaelkjdjdndkfep` across unpacked paths and
computers. Configure that exact ID once in ALLOWED_EXTENSION_IDS. Preserve the key for
future upgrades; never regenerate it during a build. Old unkeyed packages have different
Chrome IDs and their local state is not automatically migrated. Internal installation
IDs remain random per browser profile. The service accepts up to16 exact extension IDs
(32 lowercase a-p characters), without wildcards. The public key and Origin filter are
not room authentication; invitation/member capabilities remain required.

Certbot certonly/standalone handles ACME issuance and renewal on80. A root-owned successful
renewal hook atomically replaces the restricted cert/key pair and signals SIGHUP. Validate
both before server.setSecureContext; failure keeps the previous context and emits only a
fixed TLS_RELOAD_FAILED operational code. App process has no certificate-issuance or DNS
credentials. Certificate-expiry failure never falls back to WS or disables verification.

[Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html#standalone),
[TLS reload](https://nodejs.org/download/release/v26.13.1/docs/api/tls.html#serversetsecurecontextoptions).

## Bounds: canonical service resource limits

| Resource | Default hard bound / action |
| --- | --- |
| Rooms, including valid uncommitted grants reserving a slot |8; reject new preparation at capacity, never evict live rooms |
| Data/preparation sockets |32 total; at most16 unauthenticated, max2 data sockets/room |
| Reserved control sockets |8 total, separate fixed control subprotocol; no data/read/presence authority |
| First-frame authentication |5s; close on missing/invalid opening |
| Accepted TCP connections, including incomplete TLS/HTTP upgrades |64; close idle pre-admission connections after5s; this includes the40 WSS slots and bounds work before subprotocol classification |
| TLS/HTTP headers |8192 bytes,32 headers,5s header deadline; no request-body API |
| Ordinary connection opening | Per source2/s burst8; global16/s burst32; transient source buckets max256, idle expiry60s |
| Control opening / dispatch | Independent per-source2/s burst4 and global8/s burst16 opening buckets; separate global8/s burst16 first-frame dispatch bucket;8 reserved accepted control slots and priority reducer queue, never charged to ordinary opening tokens |
| Selected member messages |100/s burst200;500/s burst1000 process-wide; include duplicates |
| Changed cells/member |256/s burst512; one submitted batch until partner confirmation |
| Application frame |16KiB; UTF-8 text, max128 cells; transport limits in service protocol |
| Input queue/socket |32 frames/512KiB including active; overflow closes offending socket |
| Output/socket | Pause at64KiB, resume below16KiB;32 frames/512KiB absolute;2s no progress fails visibly |
| SQLite room body |32KiB, closed validated state; no arbitrary SQL/keys |
| Metadata budget | Actual prepare/end rows PLUS reserved terminal slots <=256 |
| End-slot reservation | One per live room or valid uncommitted locator; issuing a grant reserves room+end capacity |
| SQLite file |16MiB (4096x4096-byte pages), one writer,2s busy timeout; reserve disk space for bounded rollback journal |
| Healthy expiry sweep | Every1s and before each effect/read response; active deletion target <=5s |
| Service resources | systemd MemoryMax512MiB, MemorySwapMax0 verified on cgroupv2; bounded descriptors/tasks |

Admission reservation counts distinct unended locators, including their currently valid
grants; a live room does not consume a second reservation for the same locator. On end,
replace its reserved terminal slot with the actual EndRecord. A grant that expires without
a room releases the room/end reservation, while its idempotency cache remains bounded.
This prevents filled replay metadata from blocking credential deletion. At process/storage
capacity expose CAPACITY_REACHED or STORAGE_FAILED, never acknowledge uncommitted work.

Transient source rate keys are connection metadata used only for admission, not logged,
persisted or exported; cap/prune them and never trust arbitrary forwarded-IP headers.
Public no-account service remains susceptible to distributed availability attacks; bounds
contain application work but do not promise network-level DoS immunity. No IP/human
uniqueness or unbounded global quota registry is claimed.

These are pilot safety bounds, not an8-room throughput promise. Measure CPU, commit latency,
maximum state size, memory and SC-003 workload on the chosen host. If normal workload cannot
meet latency, report the failed capacity target rather than buy resources or alter limits
silently. No hosted billing fallback exists.

## Storage and deletion policy

State directory is owned by the service user, mode0700; database/secret files0600. Use
SQLite ordinary tables, journal_mode=DELETE, synchronous=EXTRA, secure_delete=ON,
temp_store=MEMORY and defensive mode; loading extensions is disabled. Check effective
settings at boot. Do not use WAL/PERSIST, MEMORY/OFF journal modes, FTS, backup(), changeset
archives, copied databases or history/export routes. Transient rollback recovery is
necessary atomic state, not an archive: recover hot journals then purge before listening.

Exclude the whole state directory and content-bearing process memory from host/provider
backups, volume/VM/COW snapshots, hibernation images, support bundles, swap and dumps.
Verify that the host has no unavoidable provider PITR. Disable core processing/storage
(Storage=none, ProcessSizeMax=0 at systemd-coredump level) and service core limits. Disable
Node inspector, heap snapshots, diagnostic reports, TLS key logging and raw exception dumps.
Logs/metrics contain fixed non-identifying codes and aggregate counts only; no room IDs,
addresses, frames, expanded SQL, credentials, invitations or pixels. ACME operational logs
are separate and do not receive application traffic.

On every startup create a fresh cryptographically random GrantEpoch.generation in memory
before bind, even with an empty database and unchanged GRANT_KEY_FILE. Verify grant MACs
and signed generation against this process; never restore a previous epoch. Clear no
live membership or original retention deadline merely because the generation changed.
Discard uncommitted prior-generation reservations, retaining only their bounded prepare
cache until its original expiry; never re-sign its cached grants. Resume committed rooms
using independent member tokens; unknown uncommitted creation needs a new explicit intent.

SQLite recovery and bounded expiry/record validation complete before bind. Maintain the
process-wide clock high-water mark even without room rows. A detected regression latches
CLOCK_UNSAFE, revokes readiness and blocks serving/new effects; recovery requires restart
with a maintained clock and a new epoch, not just correction within the same process.
A rollback/unsafe clock or corrupt record cannot extend access. Healthy sweeps delete
expired/current room rows and caches in one transaction. Failure remains locked with a
sanitized storage error; retry cleanup at2,4,8,16,30s then require operator action while
service admission stays unavailable. Never claim physical secure erasure of storage media;
SQLite page scrubbing does not control SSD remanence or a malicious operator's copies.

[SQLite pragmas](https://sqlite.org/pragma.html),
[temporary journals](https://sqlite.org/tempfiles.html),
[systemd service controls](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec),
[systemd-coredump](https://www.freedesktop.org/software/systemd/man/262/systemd-coredump.html).

## Operational contract

Run as a dedicated unprivileged user via systemd, with only CAP_NET_BIND_SERVICE for443,
NoNewPrivileges, protected system/home paths and write access restricted to state. Use
Restart=on-failure with bounded startup frequency; no fast endless crash loop. A duplicate
process/database writer fails startup rather than share uncontrolled authority. Both the
workspace start command and systemd use the same Linux util-linux flock launcher, holding
an exclusive nonblocking state-directory lock for the Node process lifetime. Kernel release
on crash avoids stale PID locks; no unlocked production entry is supported. Verify flock
availability on the selected host. Local fixture processes use separate temporary databases.

Graceful shutdown rejects new work, invalidates readiness, closes sockets and commits
only already-admitted transactions. A crash retains the last durable head/receipts, not
volatile presence. Upgrade compatibility is explicit v2 only; no automatic historical
restore or downgrade of storage/TLS. The signing key can survive restart; grant generations
cannot. A deliberate signing-key rotation also invalidates outstanding grants. Neither
change invalidates established independent member tokens or resets room retention.

Public deployment, firewall/DNS changes and certificate installation are later explicit
operations. Their required hostname/cert paths are configuration inputs, not authorization
for this planning run to edit a machine or spend money.

Renewal implementation clarification (T076): startup and SIGHUP share hostname and not-before/not-after validation before replacing the active TLS context. The root-owned0600 `tls/renewal.env` fixes `TLS_RENEW_LINEAGE` and `TLS_RENEW_HOST`; other lineages are ignored. Invalid candidates leave publication/context unchanged. Keep one previous validated pair for operator rollback; signal delivery alone does not prove reload success. Verify normal-TLS handshake after rotation.

Authorized shared-host deployment (2026-12-02): an existing static nginx site may share
public443 with exact `/v2/socket` routing to a verified TLS backend. Optional
`LOCAL_TLS_PORT` is a canonical integer1024–65535; when supplied Node binds only127.0.0.1,
while SERVICE_ORIGIN remains the public HTTPS origin. Unset retains direct public TLS.
No peer supplies this setting. Both hops use TLS, upstream CA/hostname checks remain on,
application logs/cache/buffering/retries are off, and neither site content nor room
capability validation is delegated to nginx. Use webroot ACME renewal and the shared
certificate hook, which confirms the exact new backend leaf before nginx reload.
Per-source Node admission limits intentionally aggregate the proxy's connections; no
forwarded address becomes authentication or an unvalidated rate-limit key.
