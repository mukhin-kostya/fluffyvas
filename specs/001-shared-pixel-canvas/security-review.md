# Security and Connection Requirements Review

**Reviewed**: 2026-11-28
**Baseline commit**: `40513efe7a5031155a31ca36ebbb2397e10b4ac3`
**Checklist**: [security.md](checklists/security.md), CHK001–CHK032
**Governing document**: [Constitution v2.0.0](../../.specify/memory/constitution.md)
**Scope**: Requirements completeness, clarity, consistency and measurability. No application execution, code-security validation or product acceptance was performed.

## Assessment

**At the baseline: 25 criteria satisfied; 7 partially satisfied; 7 distinct findings.** Every item has source evidence below.
Satisfied means the written criterion is supported at standard review depth. Partial means useful requirements exist but an identified omission or inconsistency remains. These are document findings, not demonstrated application vulnerabilities.

The core decisions are clear: all connected peers remain untrusted; their effects are confined to valid pixels and bounded current-session handling; there is no account/private-channel prerequisite, backend, relay or informal STUN exception.

Resolve G01 and G02 before implementing the peer protocol. Complete the other findings before finalizing their related acceptance criteria/tasks. The earlier built-in all-pass summary and plan-level PASS do not close these custom review findings.

The baseline review recorded assessments only. It changed neither checklist markers nor
the constitution/source requirements. Line references below refer to that baseline commit;
links are kept navigable to the updated documents.

The planning follow-up at the end records subsequent design amendments. The original
assessment and its evidence remain historical; do not read the baseline gaps as a claim
that the updated design still omits these rules.

## Evidence for Every Checklist Item

| Item | Assessment | Evidence and reasoning | Gap / qualification |
| --- | --- | --- | --- |
| CHK001 | Satisfied | [FR-024](spec.md#privacy-security-and-accessibility) and [principle III](../../.specify/memory/constitution.md#iii-contain-every-connected-peer) explicitly include a malicious connected participant; [trust boundaries](contracts/extension-ui.md#trust-boundaries-and-surfaces) includes a hostile page. | None for this criterion. |
| CHK002 | Partial | [capability allowlist](contracts/peer-protocol.md#connected-peer-capability-boundary) separates peer effects from internal commands; [runtime contract](contracts/extension-ui.md#runtime-message-contract) defines local sender boundaries. | Exact wire payload schemas are incomplete (G01); two preference-write routes disagree on shell scope (G07). |
| CHK003 | Satisfied | [FR-001–FR-005](spec.md#pairing-and-session-access) covers both handoffs, local selection, cancellation, self-pairing and a third installation; [pairing steps](contracts/manual-pairing.md#initial-pairing) spells out their sequence. | None for this criterion. |
| CHK004 | Satisfied | [FR-004](spec.md#pairing-and-session-access) defines readiness; [FR-018–FR-020](spec.md#connection-states-and-recovery) and [state table](contracts/extension-ui.md#user-visible-connection-states) specify locked versus enabled input. | None for state coverage; timing precision is assessed in CHK007/015. |
| CHK005 | Satisfied | [FR-001/004](spec.md#pairing-and-session-access), [FR-026](spec.md#privacy-security-and-accessibility) and [pairing trust explanation](contracts/manual-pairing.md#initial-pairing) explicitly separate selected connection keys from human verification and allow user-chosen exchange. | No mandatory account or private-channel prerequisite remains. |
| CHK006 | Satisfied | [FR-009](spec.md#canvas-and-drawing) requires visible pending work; [commit/ACK semantics](contracts/peer-protocol.md#proposals-ordering-and-durable-commit) distinguishes local persistence and peer acknowledgment from honest remote storage. | None for terminology; exact payload fields remain G01. |
| CHK007 | Partial | [FR-019/021/022](spec.md#connection-states-and-recovery), [timer stages](plan.md#timers-and-manual-waiting) and [human waiting](contracts/manual-pairing.md#initial-pairing) define stage starts, expiry and manual handoff separately. | Heartbeat proof issuance and confirmation receipt are not expressed uniformly in the acceptance wording (G02). |
| CHK008 | Satisfied | [FR-013](spec.md#placement-and-browsing) makes placement/color local; [FR-024](spec.md#privacy-security-and-accessibility) explicitly forbids peer control of them or permissions; [remote-input boundary](contracts/extension-ui.md#remote-input-is-never-an-internal-command) reinforces provenance. | The local shell API inconsistency in G07 does not erase this explicit remote/local distinction. |
| CHK009 | Satisfied | [principle III](../../.specify/memory/constitution.md#iii-contain-every-connected-peer) directly permits discovery UDP and requires native encrypted application traffic; [constitution check](plan.md#constitution-check) and [FR-026](spec.md#privacy-security-and-accessibility) agree. | No informal exception or server-authorization condition remains. |
| CHK010 | Satisfied | [summary](plan.md#summary) defines zero application infrastructure charges and no backend/relay; [assumptions](spec.md#assumptions) and [SC-010](spec.md#measurable-outcomes) match that scope. | Development tooling and user-supplied devices/network are distinguished from application hosting. |
| CHK011 | Satisfied | [FR-024/027](spec.md#privacy-security-and-accessibility) permits bounded rejection, throttle or current-session termination without requested effects; [principle III](../../.specify/memory/constitution.md#iii-contain-every-connected-peer) makes the same distinction. | A denial-of-service response may terminate the current session; unrelated state is outside its permitted effects. |
| CHK012 | Satisfied | [asymmetric recovery rules](contracts/peer-protocol.md#recovery-rules) explicitly forbids promoting an owner preparation from a guest claim; [bounded effects](data-model.md#bounded-peer-effects) and [security section](plan.md#security-contain-a-malicious-connected-peer) preserve owner commit authority. | None for the decision rule. |
| CHK013 | Satisfied | [SC-009](spec.md#measurable-outcomes) names page DOM, local preferences, permissions, clipboard and privileged operations as zero-external-effect criteria; [principle V](../../.specify/memory/constitution.md#v-verifiable-failure-behavior) requires adversarial coverage. | This is a measurable requirement, not proof that those checks have passed. |
| CHK014 | Satisfied | [outcome scope](spec.md#measurable-outcomes) explicitly limits convergence/durability to conforming peers and includes connected attackers for containment; [recovery limitations](contracts/peer-protocol.md#recovery-rules) repeats the boundary. | No honest-storage or Byzantine-convergence promise is made for a malicious partner. |
| CHK015 | Partial | [FR-019](spec.md#connection-states-and-recovery) and [SC-007](spec.md#measurable-outcomes) distinguishes detected loss from stale confirmation; [heartbeat rule](contracts/peer-protocol.md#heartbeats-backpressure-and-limits) supplies a precise issuance deadline. | SC-007 itself uses last confirmation rather than challenge issuance and can accept a weaker timer (G02). |
| CHK016 | Satisfied | [FR-018](spec.md#connection-states-and-recovery) requires status and next action; [FR-029](spec.md#privacy-security-and-accessibility) defines keyboard/naming/text requirements; [SC-011/012](spec.md#measurable-outcomes) gives measurable comprehension/accessibility outcomes. | None at standard requirements-review depth. |
| CHK017 | Satisfied | [FR-014–FR-019](spec.md#placement-and-browsing) covers tab/document changes and unsupported pages; [view lease rules](contracts/extension-ui.md#mount-and-active-view-authorization) specifies revocation, expiry and fresh state on return. | Permission refusal/revocation UX is separately incomplete under CHK030. |
| CHK018 | Satisfied | [FR-021–FR-023](spec.md#connection-states-and-recovery), [resume rules](contracts/manual-pairing.md#manual-resume-and-retry) and [recovery section](plan.md#recovery-and-identity) distinguish existing-path recovery, new manual negotiation and fresh pairing. | No automatic signaling or solo drawing is implied. |
| CHK019 | Satisfied | [FR-005](spec.md#pairing-and-session-access), [FR-028](spec.md#privacy-security-and-accessibility) and [expiry/Leave rules](data-model.md#expiry-leave-and-clock-assumptions) define local deletion, notification, unreachable retention and next-activation cleanup. | Claims about external copies and unreachable peers are explicitly limited. |
| CHK020 | Satisfied | [FR-002](spec.md#pairing-and-session-access) and [FR-023](spec.md#connection-states-and-recovery) require safe failure/unknown-cause handling; [safe errors](contracts/manual-pairing.md#local-limits-and-errors) and [state copy](contracts/extension-ui.md#user-visible-connection-states) provide categories and actions. | No guarantee of diagnosing a specific NAT/firewall cause is required. |
| CHK021 | Satisfied | [selection/cancellation](contracts/manual-pairing.md#initial-pairing), [resume/replay rules](contracts/manual-pairing.md#manual-resume-and-retry) and [local markers](data-model.md#bounded-local-replay-markers) cover late/stale/reused inputs and deny global registry assumptions. | None for replay scenario coverage. |
| CHK022 | Partial | [limits table text](contracts/manual-pairing.md#local-limits-and-errors) quantifies generation/import rates and marker capacity; [marker policy](data-model.md#bounded-local-replay-markers) forbids unexpired eviction and caps retention. | Cooldown duration, window/reset semantics and scope across popup closure are unspecified (G03). |
| CHK023 | Satisfied | [FR-022/023](spec.md#connection-states-and-recovery), [certificate requirements](data-model.md#session-connection-key-and-certificate-origin-private-indexeddb) and [clock/expiry policy](data-model.md#expiry-leave-and-clock-assumptions) define missing/expired/corrupt state and rollback handling; [resume fields](contracts/manual-pairing.md#exact-bundle-schemas) clamps expiry. | Resume requires unexpired local state; unsafe identity/state requires fresh pairing. |
| CHK024 | Partial | [byte/rate/buffer limits](contracts/peer-protocol.md#heartbeats-backpressure-and-limits) and [manual-code caps](contracts/manual-pairing.md#scope-and-encoding) give numeric sizes and queue limits; [validation boundary](contracts/peer-protocol.md#connected-peer-capability-boundary) requires bounded nesting/work. | No concrete nesting policy or unambiguous inbound over-limit disposition is defined (G04); exact schemas also need G01. |
| CHK025 | Satisfied | [FR-025/026](spec.md#privacy-security-and-accessibility) defines consent, addresses, ICE metadata and non-anonymity; [pre-pair disclosure](contracts/extension-ui.md#user-visible-connection-states) explicitly requires disclosure before pairing. | User choice of sharing method does not remove the disclosure requirement. |
| CHK026 | Satisfied | [FR-028](spec.md#privacy-security-and-accessibility) and [SC-010](spec.md#measurable-outcomes) distinguishes content/credentials, temporary non-secret IDs and external copies; [markers](data-model.md#bounded-local-replay-markers) and [external retention](contracts/manual-pairing.md#privacy-and-end-of-session) define bounds/ownership. | No application-controlled backup or indefinite session-history exception is implied. |
| CHK027 | Satisfied | [principle III](../../.specify/memory/constitution.md#iii-contain-every-connected-peer) explicitly rejects a browser-enforced rectangle boundary; [permission list](contracts/extension-ui.md#permissions-and-resource-contract) and [page-integration limits](contracts/extension-ui.md#remote-input-is-never-an-internal-command) constrain intended scope. | The documents state application containment rather than promising that host permissions enforce it. |
| CHK028 | Satisfied | [summary](plan.md#summary) and [network assumptions](spec.md#assumptions) describe best-effort direct reachability; [direct-path failure copy](contracts/extension-ui.md#user-visible-connection-states) excludes hidden relay fallback. | Cloudflare availability is a dependency, not a universal-connectivity guarantee. |
| CHK029 | Satisfied | [certificate persistence](data-model.md#session-connection-key-and-certificate-origin-private-indexeddb), [clock/expiry assumptions](data-model.md#expiry-leave-and-clock-assumptions) and [recovery section](plan.md#recovery-and-identity) specify intact state, native key continuity and fail-closed consequences. | Browser persistence must later be demonstrated; that implementation evidence is outside this review. |
| CHK030 | Partial | [platform/site assumptions](spec.md#assumptions) defines Chrome/normal windows/granted pages; [FR-016](spec.md#placement-and-browsing), [FR-030](spec.md#privacy-security-and-accessibility) and [site permissions](contracts/extension-ui.md#permissions-and-resource-contract) cover unsupported pages and optional grants. | The user-facing flow for a declined grant or a grant revoked during a live session is not explicit (G05). |
| CHK031 | Satisfied | [FR-001](spec.md#pairing-and-session-access) allows user-chosen sharing; [storage/disclosure scope](plan.md#storage-and-leaving) limits extension-managed outputs; [external-copy ownership](contracts/manual-pairing.md#privacy-and-end-of-session) distinguishes external retention. | Read together, the URL/log/page-display prohibition applies to extension handling, not a promise to control external copies. |
| CHK032 | Partial | [governance](../../.specify/memory/constitution.md#governance) governs all artifacts and [constitution check](plan.md#constitution-check) targets v2.0.0. | No explicit rule resolves disagreement among spec, plan and contracts or blocks affected task extraction until alignment (G06). |

## Findings and Proposed Resolutions

### G01 — Complete the claimed exact message schemas

**Priority**: High. **Affected criterion**: CHK002; also relevant to CHK024.

**Evidence**: [Peer capability contract](contracts/peer-protocol.md#connected-peer-capability-boundary), lines 44–68, lists fourteen allowed types and states that each has an exact schema. [Handshake descriptions](contracts/peer-protocol.md#channel-and-readiness), lines 17–24, and [transaction steps](contracts/peer-protocol.md#proposals-ordering-and-durable-commit), lines 74–98, describe semantics and selected fields, but do not enumerate complete payload definitions for every type. For example, the exact field names and required/optional shapes of sync.summary, sync.snapshot, ready and the acknowledgment messages are not all specified.

**Why it matters**: Rejecting unknown fields, correlating a response and specifying the expected phase require one normative shape. Otherwise implementation and contract tests must invent requirements, despite the document claiming those decisions are already complete. The capability boundary itself is explicit; this finding concerns the precision of its data contract.

**Proposed resolution**: Add a per-type field table or schema defining required/optional fields, types, lengths/ranges, permitted sender roles/phases, transaction correlation and rejection behavior. Include the owner/guest watermark fields and the exact snapshot representation. Define complete local CanvasSnapshot/CanvasDiff/SessionStatus shapes where they cross the runtime boundary. Preserve all existing capability exclusions.

### G02 — Use the same heartbeat reference event in acceptance criteria

**Priority**: High. **Affected criteria**: CHK007 and CHK015.

**Evidence**: [Heartbeat contract](contracts/peer-protocol.md#heartbeats-backpressure-and-limits), lines 152–156, expires proof no later than five seconds after challenge issuance, explicitly not after a late response. [FR-019](spec.md#connection-states-and-recovery), lines 268–271, uses renewed confirmation; [SC-007](spec.md#measurable-outcomes), lines 377–380, measures five seconds from the last valid partner confirmation. The [plan](plan.md#timers-and-manual-waiting) uses issuance.

**Why it matters**: The acceptance wording is weaker than the protocol, rather than necessarily logically incompatible. A challenge issued at t=0 with its valid response arriving at t=4 expires at t=5 under the contract. An implementation that remains enabled until t=9 could satisfy a receipt-based reading of SC-007 while violating the intended issuance deadline. Human-handoff and thirty-second stage boundaries are otherwise documented.

**Proposed resolution**: Define the confirmation event precisely and align FR-019, SC-007 and the contract: proof for a challenge issued at t expires by t+5 seconds; a late response cannot move that deadline. Retain immediate locking on known loss and the before-input check after suspension. Acceptance wording must observe issuance, response and locking times separately.

### G03 — Quantify cooldown and admission-window reset rules

**Priority**: Medium. **Affected criterion**: CHK022.

**Evidence**: [Local limits](contracts/manual-pairing.md#local-limits-and-errors), lines 104–108, permits at most three code generations and five invalid imports per minute with a visible bounded cooldown. Marker capacity, expiry and no-eviction behavior are explicit. The cooldown duration, fixed-versus-rolling window, reset event and behavior across popup closure are not defined.

**Why it matters**: Multiple materially different cooldown experiences satisfy that text. The requirements do not supply a repeatable deadline or specify whether reopening controls resets protection.

**Proposed resolution**: Choose and document one window/cooldown policy and its installation-wide lifetime. For example, a rolling sixty-second window can expose the remaining wait until the earliest counted event leaves the window, with popup closure not resetting it. This example is a proposed policy, not an existing approved requirement.

### G04 — Finish structural bounds and inbound-limit response policy

**Priority**: Medium. **Affected criterion**: CHK024.

**Evidence**: [Peer validation](contracts/peer-protocol.md#connected-peer-capability-boundary), lines 64–70, requires bounded nested sizes/work. The [limit table](contracts/peer-protocol.md#heartbeats-backpressure-and-limits), lines 163–175, supplies byte, batch, queue, rate and backpressure values. It supplies no explicit nesting policy; its generic instruction to stop the current gesture at a limit does not clearly specify the response to incoming malformed or flooded peer frames. [Manual input](contracts/manual-pairing.md#scope-and-encoding), lines 11–14, also has byte caps but no structural-depth rule.

**Why it matters**: The existing byte caps are useful and already bound raw input; this is not a claim of unlimited input. However, the checklist specifically asks for written nesting/processing bounds and behavior at each limit. It remains unclear whether inbound excess is dropped, throttled or terminates the connection, and how error responses avoid creating their own queue.

**Proposed resolution**: Define a structural-depth limit or an explicitly bounded schema-only validation policy derived from G01. Separate pre-decode byte limits from post-decode structure validation. Map inbound invalid/over-limit conditions to bounded drop/throttle/termination and any response budget; distinguish this from outgoing gesture/backpressure handling.

### G05 — Specify declined and revoked site-permission flows

**Priority**: Medium. **Affected criterion**: CHK030.

**Evidence**: [Assumptions](spec.md#assumptions), lines 404–407, define supported pages as granted pages. [FR-016](spec.md#placement-and-browsing), [FR-030](spec.md#privacy-security-and-accessibility) and [site grants](contracts/extension-ui.md#permissions-and-resource-contract), lines 21–25, describe unsupported pages, explained optional grants and least permissions. [View authority](contracts/extension-ui.md#mount-and-active-view-authorization), lines 63–66, explicitly revokes on tab/focus/document/mount change, but does not name permission removal. The state guidance does not distinguish a declined grant from a browser-restricted page.

**Why it matters**: Unsupported-page behavior is present, so this is partial coverage rather than a missing platform model. The intended next action after refusal and the fate of an already mounted view after revocation still require inference.

**Proposed resolution**: State the popup status and available local action after refusal, whether the paired session continues without an overlay, and the requirements for an active view when its grant is removed. Define a path to request access again when appropriate, without repeated prompts or remote permission control. Record whether existing data/session retention is preserved.

### G06 — Define how document conflicts stop or update task breakdown

**Priority**: Low. **Affected criterion**: CHK032.

**Evidence**: [Governance](../../.specify/memory/constitution.md#governance), lines 164–173, makes constitution compliance mandatory. The [plan gate](plan.md#constitution-check) states design compliance. Neither specifies precedence or an explicit reconciliation process among product requirements, design decisions and contracts when they differ. G02 is a concrete case where reading only one acceptance statement loses a stronger protocol requirement.

**Why it matters**: Constitution precedence is clear; claiming the entire hierarchy is absent would be inaccurate. The remaining gap is how to handle cross-document differences without a task author silently selecting a version.

**Proposed resolution**: Document a short alignment rule: the constitution governs; the spec defines product outcomes; plan/contracts refine them without weakening them; unresolved conflicts block affected task extraction until the documents agree and the design gate is rerun. An equivalent explicit workflow would also satisfy the criterion.

### G07 — Reconcile the two local preference-write contracts

**Priority**: Medium. **Affected criterion**: CHK002.

**Evidence**: [Runtime table](contracts/extension-ui.md#runtime-message-contract), line 87, allows preferences.set from a bound child or registered shell for position or selected palette index. Line 89 separately defines preferences.read/preferences.commit and restricts the shell to position only. The [surface table](contracts/extension-ui.md#trust-boundaries-and-surfaces) assigns the shell placement/bootstrap responsibilities. [Local provenance](contracts/extension-ui.md#remote-input-is-never-an-internal-command), lines 119–122, is explicit for all preference changes.

**Why it matters**: Peer-driven preference changes are clearly forbidden throughout; this is not evidence of a remote-control bypass. The local API nevertheless has two overlapping verbs with inconsistent shell key scope, leaving permission/dispatch design ambiguous.

**Proposed resolution**: Choose one preference-write command or define the legacy command as an alias with identical sender/key restrictions. Give an explicit sender-to-key table: for example, shell position only, bound local controls permitted local color/position, and no peer-derived or offscreen-originated preference mutation.

## Scope and Follow-Up

- The original review produced only this report; source requirements and both checklists
  were unchanged at that time. Subsequent planning changes are recorded below.
- No application tests, browser security tests or release checks were run; no application implementation is present in this review scope.
- There is no recommendation to add accounts, human-identity verification, a mandatory private channel, an application server, WebSockets, TURN or React.
- Proposed resolutions are review suggestions, not silently adopted product requirements.
- After the requirements are amended, rerun the affected item assessments. Checkbox approval remains with the reviewer; this report does not alter its lifecycle.

## Planning Follow-Up — 2026-11-28

The accepted clarification answers and subsequent explicit planning direction address
the seven document findings as follows. This records design remediation and consistency
review, not executed application tests or approval of custom checklist markers.

| Finding / affected criteria | Updated design evidence | Follow-up result |
| --- | --- | --- |
| G01 / CHK002, CHK024 | [Exact peer types and payloads](contracts/peer-schemas.md#frame-envelope-and-finite-payload-table), [runtime registry and output shapes](contracts/runtime-schemas.md#request-registry), [four manual bundle schemas](contracts/manual-pairing.md#exact-bundle-schemas) | Closed at design level: finite fields/types/bounds, roles/phases/correlation and unknown/extra-field rejection are explicit. Numbered duplicate handling is separate from durable operation identity. |
| G02 / CHK007, CHK015 | [FR-019 and recovery requirements](spec.md#connection-states-and-recovery), [SC-007](spec.md#measurable-outcomes), [peer heartbeat deadline](contracts/peer-protocol.md#heartbeats-backpressure-and-limits), [quickstart](quickstart.md#acceptance-validation) | Closed at design level: issuance+5 seconds, late response, immediate detected loss and suspension-before-edit use one reference event. |
| G03 / CHK022 | [FR-031](spec.md#privacy-security-and-accessibility), [local limits](contracts/manual-pairing.md#local-limits-and-errors), [admission record](data-model.md#local-admission-windows-non-secret-installation-state) | Closed at design level: independent rolling 60-second windows, exact counts, expiry, no popup reset, persistent unexpired remainder and bounded clock-failure handling. |
| G04 / CHK024 | [Peer decoder and queue limits](contracts/peer-schemas.md#bounded-decoder-and-processing), [runtime structural bounds](contracts/runtime-schemas.md#primitive-and-structural-bounds), [manual flat structure](contracts/manual-pairing.md#exact-bundle-schemas), [FR-027](spec.md#privacy-security-and-accessibility) | Closed at design level: concrete structure/work bounds and immediate incoming-violation disconnect, original retention deadline and explicit Retry. Local outgoing backpressure and valid duplicates are distinct. |
| G05 / CHK030 | [Site grant/removal flow](contracts/extension-ui.md#permissions-and-resource-contract), [site.requestAccess and local view state](contracts/runtime-schemas.md#request-registry), [FR-016/030](spec.md#placement-and-browsing), [failure checks](quickstart.md#mandatory-failure-and-security-cases) | Closed at design level: preserve RTC/confirmed work, revoke the view, explain site access separately, no background reprompt, and refresh state/readiness after grant. |
| G06 / CHK032 | [Document authority and alignment gate](plan.md#document-authority-and-alignment-gate) | Closed at design level: constitution constrains, spec defines behavior, plan/contracts refine; unresolved contradictions block affected task extraction and require a fresh gate check. |
| G07 / CHK002 | [Local preference permission union](contracts/runtime-schemas.md#request-registry), [runtime contract](contracts/extension-ui.md#runtime-message-contract) | Closed at design level: only preferences.commit; shell position only, bound local controls position/color, no peer/offscreen preference write. |

The built-in spec-quality checklist was revalidated from 14/16 to 16/16 on the amended
documents. At that planning follow-up the 32 custom security items remained unchecked; their
markers do not stand for executed security tests. Before implementation acceptance, run
the checks in quickstart against real code, including both connected-attacker roles,
duplicate/recovery boundaries, storage faults and a two-computer direct connection.

## Delegated Reviewer Approval — 2026-11-28

The user explicitly delegated checklist completion to the assistant. Reviewed baseline:
58956b4, after the second cross-artifact analysis found no remaining document findings.
All CHK001–CHK032 are approved as requirements-quality criteria, based on the per-item
evidence above, G01–G07 remediation, and the subsequent recovery/MVP corrections recorded
in research.md decision 14. The assistant has marked security.md accordingly; the built-in
requirements checklist remains 16/16. This explicit user instruction supersedes the
implementation skill's normal read-only-marker rule for this separate review action.
No implementation task, functional acceptance, browser-security test or release review
is marked complete by this approval. Those remain in tasks.md and require actual evidence.
