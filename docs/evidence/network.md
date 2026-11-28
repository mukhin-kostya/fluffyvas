# Production network and resource policy

Observed: 2026-11-28. Reproduce with `npm run build`, `npm run check:build`,
`npm run audit:extension` and `npm run test:contract`.

The production audit checks exact required permissions (offscreen, storage, scripting),
optional HTTP/HTTPS host access, resource exposure and CSP. There is no externally
connectable endpoint, remote script/style/import, test harness or runtime test switch.
It rejects fetch, WebSocket, XMLHttpRequest, dynamic code and console diagnostics in
the packaged JavaScript. The only runtime dependency is the reviewed SHA-256 utility;
there is no React runtime. Discovery contains exactly one endpoint:
`stun:stun.cloudflare.com:3478`. There are no TURN or application-server endpoints.

The native configuration contract instantiates the actual production RTC adapter with
its unchanged configuration. Browser configuration contains only that STUN endpoint;
the native channel is ordered/reliable, with no retransmission/lifetime override and
zero media transceivers. The test does not start gathering or claim external reachability.
A second browser check proves connect-src rejects both an explicit fetch and WebSocket
probe before a request is emitted. These probes exist only in the test harness.

Data flow for review: user-directed manual exchange -> fixed manual-code validation ->
native ICE/DTLS with pinned per-session certificates -> bounded transport queue -> exact
peer schema/role/generation/number checks -> sequenced durable canvas/session handler.
The worker forwards typed local view state, never a remote browser command. The shell
only mounts/positions/removes its own iframe and handles local movement. Optional site
access is requested locally. Peer input has no route to permissions, clipboard, browser
navigation, arbitrary storage keys, preferences or unrelated host content.

Failure handling includes bounded stages, proof expiry, canceled intent fencing,
protocol-error closure and explicit Retry. Deletion failures remain locked and can be
retried. Original native keys must survive resume; absent/unsafe identity requires fresh
pairing. No failure introduces a server, relay or unencrypted canvas fallback.

Native STUN/ICE metadata is not anonymous or encrypted application content. Canvas and
application-session frames use native DTLS/SCTP; pairing does not verify a person's
identity. Controlled functional tests replace only discovery with host candidates in a
separately built private package. Successful external Cloudflare discovery, two physical
machines/networks remain pending in `release.md`. The AI network/permission review is
recorded there under constitution v3.0.0; human security sign-off is not required.
