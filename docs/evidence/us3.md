# US3: focused tabs, permissions and worker continuity

Date: 2026-11-28 (client date). Scope: T052–T060.

The worker tracks one focused supported normal window/tab/top-document identity. Native
focus, tab, navigation and permission events synchronously retire the prior authority.
Asynchronous discovery is fenced by an epoch and cannot reinstall an older document.
A fixed isolated-world no-op script obtains Chrome's native top documentId; the shell
is injected only into that exact document. No page content is read and no browsing URL/
title enters retained state or the peer path. Permissions remain offscreen/storage/
scripting plus explicitly granted HTTP/HTTPS hosts, with no tabs/activeTab/webNavigation.

Each destination gets a new one-use capability and issuance-bound child lease, current
worker-owned preferences and fresh correlated coordinator state before input. Lease
checks also require the original parent shell to remain current. The worker constructs
destination-specific output: only the bound overlay gets pixels; popup gets no canvas,
and shell gets placement/revocation only. Revocation changes view authority without
ending the peer session. Permission restoration never automatically requests access.

The offscreen coordinator rebinds its runtime Port after worker loss while keeping its
existing RTC connection, handshake, native pins and peer sequence windows. Old channels
resolve uncertain commands as OUTCOME_UNKNOWN; no intent is silently resent. Publishing
while a local Port is opening/closed cannot fail the peer coordinator. A replacement
worker retires old view leases and mounts a freshly authorized child. Observed proof
invalidation also rejects any status reply issued before that lock, independently of
the runtime response number.

Executed validation:

- `npm test`: passed — 45 Node unit/integration tests, 28 native contract tests and 13
  browser tests. Strict TypeScript/unused-symbol checks, production build audit and
  `git diff --check` passed.
- Actual granted-tab switch, supported-page reload, return to the prior tab and multiple
  native windows preserved a committed black pixel and the same peer handshake. A
  non-normal popup window retired the view; closing it restored the last native-selected
  normal window. No extra hello/initial pairing occurred.
- Actual CDP ServiceWorker.stopWorker terminated the worker. The previous iframe detached,
  a new authorized iframe became usable, and the native peer handshake count remained one.
  This stopped the worker only, not the offscreen owner or the browser extension.
- Permission revocation removed the view, navigation to an ungranted destination mounted
  nothing, and a native fixture grant produced a new ready view. Both peer sessions
  stayed Connected. First-site request/denial coverage still passed.
- Twelve page-created copies of the public frame with forged capabilities obtained no
  canvas and did not consume the legitimate view's authority. A forged page preference
  message left Black selected; the real bound view could still draw. Fixed page sentinels
  were unchanged. Separate actual-sender tests deny shell/offscreen palette writes,
  reject preference writes after authority loss, and prevent old document/Port results
  from restoring authority or silently replaying a command.
- One isolated observation measured the granted destination usable 112 ms after page
  readiness and a supported reload usable after 115 ms. These are measured upper bounds
  including acceptance polling, not the 30-trial SC-005 performance acceptance. That
  controlled series remains in T072.

The test package uses native loopback WebRTC as described in us1.md; the application
retains only Cloudflare discovery and has no application server/fallback. Synthetic page
fixtures and Chrome's native permission-management test helper are tooling only. No real
codes, addresses, drawings or browsing metadata are logged. Actual desktop window-manager
focus combinations and human permission interaction remain release observations rather
than a claim based solely on headless Chromium's focus emulation.

Remaining: four-edge movement/compact UI and final containment, privacy, accessibility,
performance, CI and actual human/two-computer release evidence.
