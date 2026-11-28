# Setup Validation

Date: 2026-11-28. Scope: tasks T001–T005, extension scaffold and development tooling.

## Environment

- Project-local Node.js 26.13.1; system Node 24.11.1 was not replaced.
- TypeScript 6.0.3, esbuild 0.28.2, Playwright 1.65.1; exact patches in package-lock.json.
- Native Chromium / Chrome for Testing 159.0.8154.6, Playwright revision 1255, macOS arm64.

## Actual Results

| Command / observation | Result |
| --- | --- |
| npm install --engine-strict=false | Installed the local Node toolchain; bootstrap warned about the system Node version. No reported package vulnerabilities. |
| npm run typecheck | Passed strict TypeScript checking. |
| npm run build | Produced dist/extension with local script/CSS/HTML entries. |
| npm run check:build | Passed manifest, permission, CSP, asset existence and private-resource checks. |
| npm run build:test | Produced the separate private native-API harness. |
| npx playwright test --project=e2e | One native-browser load test passed in 4.2 seconds. |

The browser test loaded the trusted popup and overlay, observed Not connected / locked
canvas copy, and verified MV3/minimum Chrome metadata. Production excludes test harnesses,
source maps and development dependencies. The first browser run lacked the required
Chromium revision; after installing it, the test passed. Browser profiles/results stay
ignored and no identity material, SDP or drawings are included here.

These results cover the scaffold only. Protocol, pairing, persistence, drawing, recovery,
connected-attacker and release acceptance remain unchecked implementation tasks.

Browser-fixture approach: [official Playwright extension guidance](https://playwright.dev/docs/chrome-extensions).
