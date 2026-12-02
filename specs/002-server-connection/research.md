# Research: Server Connection for Shared Drawing

**Date**: 2026-11-29. **Status**: decisions resolved. Design research only: nothing
installed, provisioned or deployed; no migration acceptance tests claimed. Read-only
agents researched hosting, protocol failure cases and the current extension inventory.

## R1. Self-managed placement and deletion

**Decision**: The owner selected option B: an existing operator-controlled Linux host,
without provider recovery history. Run one Node HTTPS/WSS process and local SQLite.
Use no managed database, hosted relay, application backup or drawing-version archive.

**Rationale**: The operator can exclude the state directory from backups/snapshots.
Software has no hosting subscription; existing hardware, public reachability, hostname,
electricity, bandwidth and administration are prerequisites, not free resources supplied
by this plan. If no suitable existing host is available, deployment waits; do not buy a
VPS/domain or relax retention automatically.

**Alternatives considered**: Workers Free with Durable Objects was technically suitable
but its SQLite recovery history covers 30 days and no disable/erase-history control was
verified. The owner rejected that retention boundary. Render/Koyeb free instance storage
would add restart/persistence limitations or another database provider. Additional
client-key encryption would complicate recovery and was not selected.

[Cloudflare storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/),
[Render Free](https://render.com/docs/free),
[Koyeb instances](https://www.koyeb.com/docs/reference/instances).

## R2. Server stack and TLS

**Decision**: Retain Node 26.13.1 / TypeScript 6.0.3. Add server-only ws 8.23.1 and
@types/ws 8.18.2, pinned at implementation with a lockfile. Use native node:https,
node:crypto and node:sqlite. Runtime26 exports canonical Database, but pinned @types/node
26.6.11 declares only DatabaseSync: use its documented compatibility export as
`DatabaseSync as Database` until a separately verified type upgrade. It is a deprecated
runtime alias, not a custom declaration. SQLite remains release-candidate; pin and test
real crash/restart storage behavior. No framework, ORM,
Redis, Docker or cloud SDK is necessary.

One public TLS endpoint accepts application operations over WSS. No application HTTP
create/join/terminate API, bearer query parameter, cookie or subprotocol is needed.
A separate reserved control socket carries termination around blocked drawing output.
This keeps browser host permissions and HTTP command handling small.

An existing DNS name points to the host; public TCP443 serves WSS. Certbot standalone
uses TCP80 for ACME issuance/renewal. A privileged deploy hook installs a restricted
cert/key pair atomically and signals an unprivileged Node process to reload its TLS
context. A failed reload keeps the old working context. No TLS bypass, self-signed
production shortcut or paid hostname is introduced. A public-IP ACME deployment is a
possible later alternative, not a second untested primary setup.

**Verified sources**:
- [Node26 SQLite](https://nodejs.org/download/release/v26.13.1/docs/api/sqlite.html).
- [ws API](https://github.com/websockets/ws/blob/master/doc/ws.md).
- [Official ws metadata](https://registry.npmjs.org/ws/latest).
- [Official ws type metadata](https://registry.npmjs.org/@types%2fws/latest).
- [Certbot standalone](https://eff-certbot.readthedocs.io/en/stable/using.html#standalone).
- [Certbot hooks](https://eff-certbot.readthedocs.io/en/stable/man/certbot.html).
- [TLS context reload](https://nodejs.org/download/release/v26.13.1/docs/api/tls.html#serversetsecurecontextoptions).

## R3. SQLite current state, atomicity and deletion

**Decision**: One process owns one bounded SQLite file and serial room reducers. Use
ordinary tables and prepared values with app-fixed SQL. Explicit synchronous transactions
contain no await. Verify journal_mode=DELETE, synchronous=EXTRA, secure_delete=ON and
temp_store=MEMORY on startup; never disable journaling to avoid crash artifacts.

Save only the current confirmed base, current accepted head, at most two pending
operations, member access hashes and bounded deduplication/expiry metadata. The two grid
copies are live transaction state, not an accessible history. Delete the room record on
Leave/expiry; retain only short non-secret end markers. Recover a hot journal and purge
expired rows before listening after restart. Do not enable SQLite backup/change-history
APIs, filesystem snapshots or diagnostic dumps.

**Limit**: SQLite page scrubbing and deleting live records do not establish forensic
secure erasure from SSD wear levelling or old host images. The selected policy prohibits
retained app/provider recovery copies; host backup/snapshot/swap/core-dump configuration
must be checked. Make application deletion claims precise rather than promise physical
immunity against a malicious administrator or a participant's external copies.

[SQLite pragmas](https://sqlite.org/pragma.html),
[temporary files and crash recovery](https://sqlite.org/tempfiles.html),
[systemd execution](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec),
[resource controls](https://www.freedesktop.org/software/systemd/man/latest/systemd.resource-control.html),
[core-dump handling](https://www.freedesktop.org/software/systemd/man/262/systemd-coredump.html).

## R4. Extension ownership

**Decision**: Move the singleton connection owner to the MV3 service worker; keep Chrome
133 minimum, strict TypeScript and native Canvas. Chrome116+ WebSocket traffic can reset
the worker idle window. It does not guarantee survival through sleep, process exit or
updates; persisted access and fail-closed recovery remain necessary.

Remove the offscreen document/permission/bridge. Its current WEB_RTC reason does not
justify a WSS-only page. Keep native sender validation, isolated shell/iframe, current-tab
leases and local preferences. The application uses numbered presence traffic every two
seconds; generic transport ping is not proof of a present synchronized partner.

[Chrome WebSockets](https://developer.chrome.com/docs/extensions/how-to/web-platform/websockets),
[worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle),
[offscreen reasons](https://developer.chrome.com/docs/extensions/reference/api/offscreen).

## R5. Admission, replay and authority

**Decision**: Separate the single-use invitation from each member's private access.
Clients generate/save secrets before admission; the server stores hashes. A preparation
socket returns a short server-signed creation grant and closes. Persist its locator/grant
before committing on a new data socket. Preparation never creates a room. A grant's
absolute 30-second not-after and a process-wide latched clock guard prevent same-process
replay after the ten-minute end-marker cache is removed. Each grant also signs a fresh
random process generation; cross-process replay fails even with an empty database,
unchanged signing key and rolled-back wall time. The epoch is volatile, so no indefinite
room replay archive or extra persisted clock record is required. join/resume cannot
initialize missing room state. Repeated preparation in its issuing generation returns
the same grant/deadline; an older-generation cache entry is rejected without re-signing
or renewal. Later cache-GC preparation can only receive a new locator, never revive the
old room. Committed rooms still resume with independent member tokens; an unusable
uncommitted grant requires a fresh explicit intent, not automatic replacement.

**Alternative considered**: A durable global clock watermark could outlive deleted room
rows, but would add persisted metadata and clock-recovery rules. A fresh signed generation
directly prevents cross-start creation replay while preserving the existing bounded
prepare/end metadata policy. Maintained host clocks remain required for live-room expiry;
generation changes do not reset any room deadline or restore readiness.

Origin checks are supplementary browser isolation, not authentication against arbitrary
clients. Room/member capabilities provide authority. A local singleton and journal enforce
one room per normal installation across tabs; no account-free protocol proves that a
custom client inventing identities is one physical person/device.

## R6. Ordered edits and delivery

**Decision**: One server revision order replaces owner-led prepare/commit. Each member
has at most one submitted operation until shared confirmation; both together have at
most two accepted but unconfirmed revisions. Atomically save the head and receipt before
acceptance. Exact retained repeats return the original outcome; obsolete counters never
apply again; altered retained repeats fail.

Both members acknowledge applying validated state. Their common applied watermark
advances the confirmed base. Full snapshots resolve gaps/restarts without a history log;
accepted but unconfirmed edits survive and are reconciled. A readiness round pins an
immutable confirmed prefix; newer edits cannot constantly invalidate that proof and
starve drawing. Local input remains bounded while its one submitted slot is occupied.

## R7. Presence, expiry and control

**Decision**: Two-second paired challenge cadence, five-second issuance deadlines and
current socket binding. Only both fresh answers renew mutual contact, using round issuance
rather than late reply arrival. UI proof is correlated to local request issuance. Server
or worker restart restores no fresh presence. Invitation expiry is five minutes (owner update, 2026-12-02); a selected
guest admitted just before expiry has a separate30-second initial-sync deadline. This does
not extend an unjoined invitation. Recovery expires ten minutes after mutual contact.

Leave fences local intent before network work, clears local authority and uses one
bounded reserved control socket. Existing members can end the whole room; a valid owner
grant can tombstone an unknown/pending creation. An unselected guest cannot terminate the
creator's room. If its cancelled admission arrives late, it cannot obtain fresh local
answers; provisional synchronization expires within30s without reviving local access.

A one-second cleanup sweep plus expiry checks before every effect handles deletion.
Storage/runtime failures are explicit; an unavailable process purges before serving after
restart. No silent deadline reset, endless retry loop or unknown-outcome resubmission.

## R8. Bounds, budgets and verification

**Decision**: An eight-room hobby process with finite socket/admission/state budgets,
512MiB service memory cap and16MiB SQLite page cap. These are safety bounds, not measured
capacity or guaranteed availability under public-service abuse. Admission/flood/backpressure
and disk-full errors cannot claim success or evict another live room. No paid provisioning.

Keep existing Node tests, esbuild and Playwright. Add real WSS/service process tests and
SQLite fault/restart tests; no Workers tooling or providers remain selected. Split DOM/
Chrome and server type contexts. Local loopback WS fixtures are private only and cannot
stand in for production TLS or two physical networks. Record new evidence; old WebRTC
passes do not prove this migration. See [validation matrix](contracts/migration-validation.md).
