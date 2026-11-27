# FluffyVas Constitution

## Core Principles

### I. Network Code That Humans Can Review

The network layer MUST separate transport, data validation, and connection management
from presentation and emotional support logic. A request or message MUST be traceable
from its initiator to its outcome without hidden side effects.

- Each network interaction MUST explicitly define its destination, data format,
  authorization requirements, timeout, cancellation, and error handling.
- Retries and reconnection MUST have bounded frequency and explicit stop conditions.
  Operations with side effects MUST only be retried with protection against duplication.
- Duplicated network logic and new abstractions MUST explain why the existing mechanism
  is insufficient. Dependencies MUST have a documented justification.
- Changes to network behavior MUST include a human-readable description of the data flow
  and affected failure scenarios in the plan or change description.

Simplicity enables a human reviewer to verify behavior and trust boundaries from the code.

### II. Truthful and Understandable Connection Status

The interface MUST communicate whether a feature is actually ready to work. Starting
a request or opening a transport alone MUST NOT be treated as proof of service readiness.

- Network features MUST distinguish connecting, ready, disconnected, recovering, and
  error states where applicable. Request-based interactions MUST show the current
  operation's state; a persistent connection is not required.
- The feature specification MUST define the readiness condition and how long a status
  remains valid. The status MUST update when a failure is detected or that period expires.
- Users MUST receive an understandable explanation of a problem and an available next
  action: retry, wait for recovery, or restore authorization, where applicable.
- Errors MUST NOT remain hidden behind an endless loading indicator. A timeout MUST
  produce a visible outcome. Status MUST be conveyed through text, not color alone.
- The interface MUST NOT report successful delivery or storage before the confirmation
  required by the protocol. Waiting for confirmation MUST be shown separately.

Users need to understand whether support is working and what happened to their action.

### III. Security by Default

Every feature MUST preserve trust boundaries between web pages, extension scripts,
the privileged extension context, and remote services.

- Browser permissions and host access MUST be limited to what the feature requires.
  Additional privileges MUST be justified in the specification and reviewed.
- External connections MUST use encrypted transport with certificate validation.
  Production builds MUST NOT downgrade transport security.
- Incoming messages MUST be validated for structure and permitted size before use.
  Extension messages MUST also validate the sender, origin, and permission to perform
  the requested action.
- Data from pages, users, and services MUST NOT be executed as code or inserted into
  the interface as unvalidated HTML. The content security policy MUST restrict code
  execution; loading executable code from remote sources is prohibited.
- Server secrets MUST NOT be bundled with the extension. User tokens MUST NOT be
  exposed to pages, logged, or placed in URLs. Token storage and lifecycle MUST be
  justified against the threats of the browser environment.
- Remote data access MUST be authorized by the server. Interface and extension checks
  MUST NOT substitute for server-side authorization.

Security MUST be supported by threat analysis and verification of specific controls.
An assertion of absolute immunity to attacks is not an acceptance criterion.

### IV. Privacy for Emotional Support

Support conversations and information about emotional state MUST be treated as sensitive.
Collection, transmission, and storage MUST be limited to the stated feature's needs.

- Before sensitive data is transmitted, users MUST receive a clear explanation of what
  is sent, to whom, and why. Transmission MUST require an explicit user action or prior
  consent to the specific feature.
- Conversation content, tokens, and personal data MUST NOT appear in diagnostic logs
  or telemetry. Diagnostics MUST use non-identifying error codes and states.
- Specifications for stored data MUST define its storage location, retention period,
  and deletion mechanism. Indefinite retention by default is prohibited.
- Access to page content and browsing history MUST NOT be requested unless required
  for an explicitly documented user scenario.

Trust in emotional support depends on predictable handling of personal information.

### V. Verifiable Failure Behavior

Changes to networking, connection status, or security boundaries MUST include verification
appropriate to their risk. Checks MUST evaluate observable behavior rather than mirror
implementation details.

- Affected network scenarios MUST cover success, offline operation, timeouts,
  disconnection, recovery, and service failure.
- Authorization expiry MUST be checked when authorization is used. Changes to input
  handling or messaging MUST cover malformed data and untrusted senders.
- Cancellation, retries, and reconnection MUST NOT create duplicate actions, concurrent
  recovery loops, or interface updates from obsolete operations.
- Interface verification MUST confirm that status text matches the actual state,
  the next action is accessible, and success is never reported falsely.
- Reproducible checks for affected behavior MUST be automated. Manual checks MUST record
  their steps and actual outcomes. Inapplicable scenarios MUST have a brief justification.

## Product and Architecture Constraints

FluffyVas is a browser extension for emotional support. Supported browsers, technologies,
services, and interaction patterns MUST be chosen in specifications and plans. This
constitution does not prescribe a technology stack or a persistent network connection.

Plans for network features MUST describe extension execution contexts, data flow, trust
boundaries, readiness and failure conditions, and the effects of suspending and restarting
background contexts where relevant. Diagnostics MUST distinguish transport, authorization,
and service failures without exposing sensitive data in user messages or logs.

## Development and Review Workflow

1. Specifications MUST define user outcomes, interface states, and measurable acceptance
   criteria, including applicable failure scenarios.
2. Plans MUST be checked against all five principles. Network changes MUST document
   threats and controls with enough detail for a human review.
3. Changes MUST remain small enough to review; independent changes MUST be separated.
   Descriptions MUST explain the purpose, behavior changes, and verification results.
4. Before merging, a human MUST review network flow, permissions, data handling, and
   whether interface states match actual behavior.
5. A constitutional violation or an identified authorization bypass, execution of
   untrusted code, or sensitive data disclosure MUST block merging and release until
   corrected and verified again.
6. Project documentation, code comments, interface copy, and commit messages MUST use
   English unless a feature specification explicitly requires localized user content.

## Governance

This constitution establishes mandatory rules for FluffyVas specifications, plans,
implementation, and reviews. Compliance MUST be checked during planning and before merging.
Change descriptions MUST record the compliance result and justify inapplicable requirements.
Dependent templates and commands read the constitution at runtime.

An amendment MUST document its reason, changed rules, effects on existing specifications
and code, and any work needed to restore compliance. The project owner MUST authorize
amendments before they take effect; an explicit instruction to update the constitution
constitutes authorization for that change. Deviations from mandatory rules MUST be made
through explicit amendments; silent exceptions are prohibited.

Versions follow SemVer: MAJOR for removals or incompatible redefinitions of rules;
MINOR for new principles or materially expanded requirements; PATCH for wording
clarifications that do not change obligations. The ratification date MUST remain unchanged.
The amendment date MUST be updated for each amendment. Initial adoption is version 1.0.0.
Temporary Sync Impact Reports MUST be removed before committing the constitution.

**Version**: 1.0.0 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-11-28
