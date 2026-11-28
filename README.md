# FluffyVas

A small shared pixel canvas for two people, carried between your browser tabs.
Desktop Chrome 133+ in normal windows is supported. TypeScript, Canvas 2D and native
WebRTC; no React, accounts, application backend, hosted signaling, WebSockets or TURN.

This is a pre-release implementation. Automated evidence is in [docs/evidence](docs/evidence).
First-time human usability and the two-physical-computer/network observation remain
pending. The AI security review is recorded in [release status](docs/evidence/release.md);
constitution v3.0.0 does not require human security sign-off.

## Build and install

Use Node.js 26.x and npm. From the repository root:

```sh
npm ci
npm run typecheck
npm run build
npm run check:build
npm run audit:extension
```

Open `chrome://extensions`, enable Developer mode, select **Load unpacked** and choose
`dist/extension`. Repeat on your partner's computer. Pin FluffyVas in the toolbar for
easy access. After rebuilding, reload the unpacked extension. Never install `.test-build`;
it contains private automation controls and replaces production discovery for testing.

## Connect and draw

1. Open FluffyVas on both computers and read **How sharing works**. Check the consent box.
2. One person chooses **Create offer**, then **Copy message** and sends the entire
   `FV1:` message using any communication method they choose.
3. The other person pastes it into **Connection message from your partner**, chooses
   **Accept offer**, then copies and returns their complete reply.
4. The first person pastes the reply and chooses **Import reply**. Wait until both
   interfaces show **Connected**. A generated code alone does not enable drawing.
5. On an ordinary HTTP/HTTPS page, choose **Allow on this site** in FluffyVas and accept
   Chrome's native site-access request. Repeat only for sites where you want the overlay.
   Declining/revoking access preserves the peer session; browser-owned pages use the popup.
6. Choose a color below the 64×64 canvas and draw. Both people share the same canvas.
   Pending changes are shown separately from confirmed pixels. Drawing is locked while
   alone, waiting or recovering; offline strokes are not queued for later delivery.

Drag any outside edge to move the canvas. The position stays fixed while scrolling and
follows your currently selected supported tab. Color and position are local preferences.
Use the named arrow controls or focus an edge and use arrow keys for keyboard movement.
At small viewport sizes, compact controls provide status, Leave and access to FluffyVas.

## Interruption and leaving

An intact idle channel can recover automatically after a fresh reachability check.
Otherwise use **Retry** and follow the popup: the original offer creator chooses
**Create recovery offer**, the partner chooses **Accept recovery offer**, and the
creator imports that reply. Resume requires both original unexpired identities and
session state. Missing or expired state requires fresh pairing. There is no relay
fallback; some NAT/firewall combinations cannot connect directly.

**Cancel exchange** stops a pending exchange. **Leave session** immediately clears this
device's session and key when storage succeeds and notifies a reachable partner. If a
storage error prevents clearing, the interface stays locked; retry Leave. An unreachable
partner locks when proof expires and deletes on its own deadline, at most ten minutes
after its last fresh synchronized contact, or before UI on its next activation.

## Privacy and permissions

Canvas/session frames use encrypted native WebRTC data channels. Your peer learns
connection addresses; Cloudflare STUN receives discovery metadata, which is not encrypted
canvas traffic or an anonymity service. Copied codes can contain addresses and temporary
ICE credentials. Codes select a connection and do not verify a person's identity.
Use a sharing method you trust. External chat/clipboard copies remain under your control.

Required permissions are `offscreen` (persistent RTC owner), `storage` (local state) and
`scripting` (the overlay shell). HTTP/HTTPS host access is optional and requested locally.
No browsing-history permission is requested. Chrome does not enforce a rectangle-only
permission: isolation, exact message validation and the limited shell enforce the
application boundary. A connected peer can affect only the canvas and bounded session
protocol, not local settings or unrelated page/browser content. This is a tested boundary,
not an absolute immunity claim. There is no telemetry or application-content logging.

## Validation

```sh
npx playwright install chromium
npm test
npm run test:performance
# Optional: actual elapsed ten-minute retention observation
npm run test:release
```

On Linux CI, install browser system dependencies with
`npx playwright install --with-deps chromium`. Run performance measurements alone after
the functional suites. Tests use synthetic drawings and disposable profiles; they do
not read the system clipboard. Only the private test package uses native host-candidate
loopback ICE. A local fixture web server is test tooling and is never an application
server. No test traces, screenshots, personal pages, codes or addresses are published.

The detailed [quickstart](specs/001-shared-pixel-canvas/quickstart.md),
[contracts](specs/001-shared-pixel-canvas/contracts) and
[constitution](.specify/memory/constitution.md) define behavior and review requirements.
