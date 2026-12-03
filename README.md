# FluffyVas

This project was built entirely through vibe coding with AI. It has not undergone
an independent code review.

## What is FluffyVas?

A small shared pixel canvas for two people, available over your current authorized Chrome tab. Drag its edges to move it; scroll the page without moving the canvas. Color, position and canvas visibility are local preferences. Use the switch beside the name in the extension popup to hide/show the canvas; hiding it keeps the room connected and stays in effect across tabs and restarts. The canvas appears only for an admitted two-person room, stays locked during recovery, and is removed when the session ends. Enabling the switch or granting site access alone never creates a canvas. Drawing requires both participants to be connected and synchronized.

The extension uses TypeScript, native canvas and a worker-owned WSS connection. A separate self-hosted Node service orders changes and retains the current canvas for bounded recovery. There are no accounts, direct-connection fallback, React or hosted-provider dependency.

Create one private six-character invitation code (`A–Z` and `0–9`), send it through your chosen channel, and let the second person join. No reply code is needed. Anyone holding an unused invitation can join first. Invitations expire after five minutes; established rooms expire ten minutes after the last confirmed mutual contact. Either participant can use Leave session in the extension popup to end the room.

WSS encrypts each connection to the service. The service sees canvas content and network addresses; this is not end-to-end encryption or identity verification. Service messages cannot control pages, permissions, clipboard, navigation or local settings. Optional page access is granted through Chrome for sites you choose.

## How to run the extension

Use Chrome 133 or later and Node 26.13.1. Both participants need the extension and access to the same running FluffyVas server.

Install the pinned dependencies and build the extension. Replace `<your-service-domain>` with your server's actual domain; `SERVICE_ORIGIN` must be its exact HTTPS origin, without a trailing slash:

```sh
npm ci
export SERVICE_ORIGIN="https://<your-service-domain>"
npm run build
npm run check:build
npm run audit:extension
```

On Windows in PowerShell, use `$env:` instead of `export`. For the deployed server:

```powershell
$env:SERVICE_ORIGIN = "https://fluffyvas.site"
npm run build
npm run check:build
npm run audit:extension
```

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select `dist/extension` from this repository.
3. Chrome should show the shared extension ID `fmfhofkkagjlibaboiaelkjdjdndkfep`. The server allows this ID once for all participants; no per-computer registration is needed.
4. Open a regular website and click FluffyVas in Chrome’s toolbar. Choose **Allow on this site**, check the displayed site and approve Chrome’s permission dialog to display the canvas. Declining keeps the room connected.
5. Create an invitation and send it privately to your partner. They join through their extension; drawing unlocks after both participants are connected and synchronized.

The public `key` in `extension/manifest.json` fixes the unpacked extension ID across paths and computers ([Chrome documentation](https://developer.chrome.com/docs/extensions/reference/manifest/key)). Keep this key unchanged for future upgrades. Each browser installation still has its own random internal participant identity. The public key is not a secret or room authentication.

This shared ID was introduced before the owner installed the extensions. Loading this version over an older unkeyed package creates a different Chrome extension identity; old local state is not automatically transferred. Same-ID upgrades from direct-connection packages clear their old drawings and credentials; create a fresh invitation. Never use a private fixture build as a distributed release.

### Development checks

```sh
npx playwright install chromium
npm test
npm run test:performance
```

The functional pipeline includes schemas, SQLite/TLS, native extension contracts, browsing, scripted same-path upgrades and package-policy checks. Fixtures own disposable profiles/storage and a private loopback service. They do not demonstrate public hosting or usability with real participants. `npm run test:release` separately observes a real ten-minute retention interval.

The opt-in `npm run test:public` builds/audits the production package and exercises the configured public WSS service with two disposable browser profiles. It requires explicit authorized endpoint/extension-ID inputs; without them it reports unperformed before contacting anything. See the [validation guide](specs/002-server-connection/quickstart.md) for setup. This does not replace two physical computers or participant observations.

After updating to six-character invitations, reload the extension on both computers and create a fresh code. Previous long `FV2:` invitations are no longer accepted.

## How to run the server

Public use requires an existing Linux host, a domain and a trusted TLS certificate. The supported setup uses Ubuntu 24.04 LTS, Node 26.13.1 and a dedicated unprivileged `fluffyvas` service user. The host must accept public TCP 443 for WSS and TCP 80 for ACME certificate issuance/renewal and HTTPS redirects.

From the repository root, install dependencies and build the server:

```sh
npm ci
npm run build --workspace server
npm run audit:server
```

Follow the [server operations guide](docs/server-operations.md) to prepare the service user, protected directories, certificate pair and renewal hook. Create the grant key once as the service user:

```sh
npm run init-key --workspace server -- --file /etc/fluffyvas/keys/grant.key
```

Configure the protected `/etc/fluffyvas/service.env` with:

| Variable | Value |
| --- | --- |
| `SERVICE_ORIGIN` | The same exact HTTPS origin used to build both extensions |
| `TLS_CERT_FILE` | `/etc/fluffyvas/tls/current/cert.pem` |
| `TLS_KEY_FILE` | `/etc/fluffyvas/tls/current/key.pem` |
| `STATE_DIRECTORY` | `/var/lib/fluffyvas` |
| `GRANT_KEY_FILE` | `/etc/fluffyvas/keys/grant.key` |
| `ALLOWED_EXTENSION_IDS` | `fmfhofkkagjlibaboiaelkjdjdndkfep` for the shared FluffyVas build; no wildcard |

With that configuration loaded, run the configuration check as the service user:

```sh
npm run check-config --workspace server
```

Install the repository under `/opt/fluffyvas` and the supplied `server/deploy/fluffyvas.service` unit under `/etc/systemd/system/`, following the ownership and storage safeguards in the operations guide. Start the service through systemd:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now fluffyvas.service
```

For a foreground check with the same protected configuration loaded as the service user, use `npm run start --workspace server`. Supported starts use the supplied launcher and its database writer lock.

The current backend is deployed at **https://fluffyvas.site**, sharing HTTPS with the existing interview-preparation site. WebSockets use `/v2/socket`; the shared-host setup is documented in the operations guide. Missing production configuration fails packaging; nothing rents infrastructure automatically. See the [data flow](docs/server-data-flow.md) and [actual evidence](docs/evidence/server-connection.md) for privacy details and verification limits. Feature001 documents describe the historical direct transport.

For the deployed service, build with `SERVICE_ORIGIN=https://fluffyvas.site`. The server's allowed-origin list contains the shared ID `fmfhofkkagjlibaboiaelkjdjdndkfep`, used by both computers. No wildcard is enabled.
