# Implementation Plan: Server Connection for Shared Drawing

**Feature context**: `002-server-connection`; Git branch: `main`.
**Date**: 2026-11-29. **Spec**: [spec.md](spec.md).
**Status**: Phase 0 research complete except the hosting retention decision; Phase 1 pending.

## Summary

Replace direct WebRTC/manual offer-reply exchange with one service-authoritative room
for two members over WSS. Preserve native TypeScript/Canvas, active-tab behavior, local
preferences and isolation. Use independent invitation/member credentials, a serialized
room revision order, bounded durable operation receipts, partner-applied confirmation,
fresh two-member readiness and the accepted ten-minute invitation/recovery lifetimes.

The technically preferred zero-cost candidate is Workers Free with SQLite Durable
Objects and hibernating sockets. Its provider-managed 30-day point-in-time recovery
requires a retention decision before final storage contracts can be approved. The owner
has been asked; no change to deletion promises is assumed. See [research.md](research.md).

## Technical Context

**Language/Version**: Existing TypeScript 6.0.3 and Node 26.13.1; native DOM/Canvas, no React.

**Primary Dependencies**: Existing esbuild and Playwright retained. Candidate server tools:
wrangler 4.169.1, @cloudflare/vitest-plugin 1.10.1 and vitest 5.1.2; not installed.

**Storage**: Versioned local room/member state in extension-private storage; current server
room snapshot plus two bounded operation receipts. NEEDS CLARIFICATION: accept disclosed
Cloudflare provider recovery history, choose a self-managed host, or add protection so
provider history does not expose a recoverable canvas. No drawing-version history or
application-managed content backups are planned.

**Testing**: Pure shared-schema/reducer tests, provider-runtime storage/socket tests,
native Chrome runtime/overlay tests, isolated performance and physical-network release
observations; only synthetic data and aggregate reports.

**Target Platform**: Desktop Chrome 133+ MV3. Service placement pending the retention choice.

**Project Type**: Browser extension plus a separately built TypeScript room service.

**Performance Goals**: Existing spec SC-001–SC-010, including p95 partner visibility500ms,
all accepted changes2s under the stated network/workload envelope, and five-second
readiness expiry. These are targets, not measurements from the old WebRTC implementation.

**Constraints**: Two fixed members; no solo/offline drawing, unknown/extra message fields,
unbounded queues, page access outside the overlay, plaintext production transport or
paid resources. Five-second readiness, 30-second attempts and ten-minute lifetimes.

**Scale/Scope**: Hobby/free-quota pilot, not unlimited daily sustained throughput. Provider
caps must fail safely without automatic billing; capacity and admission budgets must be
calculated from actual operations and measured before a release capacity claim.

## Constitution Check

*Pre-research gate against constitution v4.0.0: the proposed WSS migration is permitted.*

| Principle | Preliminary design | Gate |
| --- | --- | --- |
| I. Reviewable networking | Separate shared schemas, room authority, transport and local UI; explicit effects and bounded retries. | PASS for direction |
| II. Truthful status | Partner-applied confirmation and fresh two-member proof; server/socket availability alone cannot unlock. | PASS for direction |
| III. Containment | Capability-bound rooms; exact validation; no room-to-browser commands; preserve native sender/view authority. | PASS for direction |
| IV. Privacy | No application history/logged content; finite active retention. Provider recovery-history treatment is unresolved. | PENDING |
| V. Failure verification | New server restart, duplicate, expiry, quota, adversarial and native-upgrade evidence required. | PASS for test scope |

**Post-design gate**: not evaluated. Final plan/contracts must not claim compliance or
readiness for task extraction while the provider-retention question remains unresolved.

## Project Structure

### Documentation (this feature)

The final output will include this plan, research.md, data-model.md, contracts/ and
quickstart.md. Only plan.md and research.md are drafted so far; Phase 1 awaits the
retention decision. tasks.md belongs to a later speckit-tasks invocation.

### Source Code (repository root)

Planned responsibilities, not code created by this planning run:

- `shared/`: bounded service schemas, canonical operations and grid/digest primitives.
- `server/`: admission, authenticated room sockets, serial ordering, current state and expiry.
- `src/background/`: singleton WSS owner, local journal, runtime router and active-view authority.
- Existing `src/content/`, `src/overlay/`, `src/popup/`: preserve behavior and replace connection controls.
- `tests/`: separate shared/server, local-service integration, native contracts, UI and release evidence.

**Structure Decision**: Move connection ownership from offscreen to the MV3 service worker;
remove the offscreen permission/context/bridge and all RTC/SDP/certificate/peer-authority
paths. Keep local preferences and overlay isolation. Final file-level migration and test
contracts follow the storage selection.

## Complexity Tracking

No constitutional exception is assumed. Provider-managed recovery history cannot be
silently treated as application deletion. The unresolved choice is a real data-handling
decision, not permission to install dependencies, provision infrastructure or deploy.
