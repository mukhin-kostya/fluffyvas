# FluffyVas

A small shared pixel canvas for two people, available over your current authorized Chrome tab. Drag its edges to move it; scroll the page without moving the canvas. Color and position are local preferences. Drawing requires both participants to be connected and synchronized.

The extension uses TypeScript, native canvas and a worker-owned WSS connection. A separate self-hosted Node service orders changes and retains the current canvas for bounded recovery. There are no accounts, direct-connection fallback, React or hosted-provider dependency.

Create one private invitation, send it through your chosen channel, and let the second person join. No reply code is needed. Anyone holding an unused invitation can join first. Invitations expire after ten minutes; established rooms expire ten minutes after the last confirmed mutual contact. Either participant can Leave to end the room.

WSS encrypts each connection to the service. The service sees canvas content and network addresses; this is not end-to-end encryption or identity verification. Service messages cannot control pages, permissions, clipboard, navigation or local settings. Optional page access is granted through Chrome for sites you choose.

Use Node 26.13.1 and the pinned lockfile:

```sh
npm ci
npx playwright install chromium
npm test
npm run test:performance
```

The functional pipeline includes schemas, SQLite/TLS, native extension contracts, browsing, scripted same-path upgrades and package-policy checks. Fixtures own disposable profiles/storage and a private loopback service. They do not demonstrate public hosting or usability with real participants. `npm run test:release` separately observes a real ten-minute retention interval.

For a production extension, configure `SERVICE_ORIGIN` to your existing service's exact HTTPS origin, then run:

```sh
npm run build
npm run check:build
npm run audit:extension
npm run build --workspace server
npm run audit:server
```

Load `dist/extension` through Chrome's developer-mode extension page. Preserve the same installation path/package identity when upgrading. Old direct-connection drawings and credentials are cleared; create a fresh invitation. Never use a private fixture build as a distributed release.

An existing Linux host, domain and trusted TLS certificate are required for public use. No host is currently supplied or deployed. Missing production configuration fails packaging; nothing rents infrastructure automatically. See [operations](docs/server-operations.md), [data flow](docs/server-data-flow.md), [validation guide](specs/002-server-connection/quickstart.md) and [actual evidence](docs/evidence/server-connection.md). Feature001 documents describe the historical direct transport.

The opt-in `npm run test:public` builds/audits the production package and exercises the configured public WSS service with two disposable browser profiles. It requires explicit authorized endpoint/extension-ID inputs; without them it reports unperformed before contacting anything. See the validation guide for setup. This does not replace two physical computers or participant observations.
