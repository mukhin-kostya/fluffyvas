# FluffyVas Constitution

## Core Principles

### I. Network Code That Humans Can Review

The network layer MUST separate transport, data validation, and connection management
from presentation and emotional support logic. A request or message MUST be traceable
from its initiator to its outcome without hidden side effects.

- Each network interaction MUST explicitly define its destination, data format,
  session admission rules, timeout, cancellation, and error handling.
- Retries and reconnection MUST have bounded frequency and explicit stop conditions.
  Operations with side effects MUST only be retried with protection against duplication.
- Duplicated network logic and new abstractions MUST explain why the existing mechanism
  is insufficient. Dependencies MUST have a documented justification.
- Changes to network behavior MUST include a human-readable description of the data flow
  and affected failure scenarios in the plan or change description.

Simplicity enables a human reviewer to verify behavior and trust boundaries from the code.

### II. Truthful and Understandable Connection Status

The interface MUST communicate whether a feature is actually ready to work. Starting
a request or opening a transport alone MUST NOT be treated as proof of peer readiness.

- Network features MUST distinguish connecting, ready, disconnected, recovering, and
  error states where applicable. Request-based interactions MUST show the current
  operation's state; a persistent connection is not required.
- The feature specification MUST define the readiness condition and how long a status
  remains valid. The status MUST update when a failure is detected or that period expires.
- Users MUST receive an understandable explanation of a problem and an available next
  action: retry, wait for recovery, or exchange new pairing information, where applicable.
- Errors MUST NOT remain hidden behind an endless loading indicator. A timeout MUST
  produce a visible outcome. Status MUST be conveyed through text, not color alone.
- The interface MUST NOT report successful delivery or storage before the confirmation
  required by the protocol. Waiting for confirmation MUST be shown separately.

Users need to understand whether support is working and what happened to their action.

### III. Contain Every Connected Peer

Every connected peer MUST be treated as potentially malicious. Its capabilities MUST
be limited to valid shared-canvas pixel changes and the explicitly defined connection,
synchronization, and session-lifecycle protocol. Successful pairing MUST NOT grant any
additional ability to control the host page, extension, or browser.

- Incoming data MUST match a finite, documented message schema. Validate message type,
  fields, pixel coordinates, palette values, session context, size, rate and bounded
  processing before applying effects. Unknown or invalid input MUST be rejected without
  applying its requested effects; safe rejection, throttling or termination remain allowed.
- Peer messages MUST NOT specify executable code, HTML to insert, DOM selectors,
  navigation targets, arbitrary network requests, storage keys, or browser API calls.
  Validated protocol handlers MAY update the canvas and defined session state only;
  there MUST NOT be a generic remote-command or privileged-operation forwarding path.
- Local overlay placement, selected drawing color, browser permission grants and
  unrelated local preferences MUST NOT be controlled by the remote participant.
- Page integration code MUST be limited to mounting, positioning and removing the
  extension overlay and handling its own local controls. It MUST NOT read or modify
  unrelated page content. Peer-controlled values MUST NOT reach page DOM operations.
- Browser permissions and host access MUST be limited to documented overlay needs.
  Chrome does not enforce a permission boundary around a canvas rectangle; isolation,
  small page-integration code and review MUST enforce this application boundary.
- Messages between extension contexts MUST validate their actual sender, origin and
  permitted operation. A host page or unrelated frame MUST NOT obtain privileged access
  by imitating an extension message. Pairing material MUST remain outside page-readable UI.
- Canvas and application-session traffic MUST use encrypted transport. A separate
  application server with WebSocket over TLS (WSS) MAY replace direct WebRTC. WSS MUST
  retain standard browser TLS certificate and hostname validation; plaintext WebSocket
  (WS) and other unencrypted application-data fallbacks are prohibited in production.
  If WebRTC is used, native encrypted data channels and standard browser transport and
  fingerprint validation MUST remain enabled.
- Server-delivered data MUST pass the same finite schema, session-context and bounded
  processing checks as direct peer input. A server connection MUST NOT grant page,
  preference, permission or browser-control capabilities. A server MUST validate client
  input, enforce room/session membership and bound message size, rate and queued work
  before relaying or applying effects. Clients MUST NOT choose arbitrary destinations
  from peer-controlled values; application endpoints MUST be documented and constrained.
- When WebRTC is used, native STUN/ICE discovery and connectivity checks MAY use
  protocol-required unencrypted UDP, including the free Cloudflare STUN endpoint. This
  allowance is limited to discovery/connectivity metadata; it MUST NOT carry canvas content or arbitrary
  sensitive application data. Discovery MUST NOT be presented as encrypted or anonymous.
- Joining another participant MUST require a user-directed invitation or connection
  action under documented session-admission rules. Manual WebRTC description exchange
  is not mandatory; server-mediated invitations and rooms MAY be used. Accounts, login
  and independent real-world identity verification are not required. When connection
  information is exchanged manually, its sharing method is the users' choice. The UI
  MUST NOT claim verified human identity merely because a connection is encrypted or established.
- Data from peers and pages MUST NOT execute as code or become unvalidated HTML.
  The content security policy MUST restrict code execution; remote executable code
  loading is prohibited. Connection secrets MUST NOT appear in logs, URLs or page DOM.

Security is demonstrated by containing an adversarial participant even after a successful
connection. Encryption protects transport; it does not make incoming content trustworthy.
An assertion of absolute immunity to attacks is not an acceptance criterion.

### IV. Privacy for Emotional Support

Support conversations and information about emotional state MUST be treated as sensitive.
Collection, transmission, and storage MUST be limited to the stated feature's needs.

- Before sensitive data is transmitted, users MUST receive a clear explanation of what
  is sent, to whom, and why. Transmission MUST require an explicit user action or prior
  consent to the specific feature.
- Before connecting, explain which participant and services receive application data
  and connection metadata, and why. For WebRTC, disclose direct-peer address visibility,
  STUN discovery metadata and addresses/ICE credentials in copied connection information.
  For a server-mediated design, disclose server access to addresses and any plaintext
  application content available at TLS termination. Encryption MUST NOT be presented
  as anonymity. Client-server TLS alone MUST NOT be presented as end-to-end encryption
  between participants; any end-to-end claim MUST specify and verify the mechanism
  protecting application content from intermediary services.
- Conversation content, tokens, and personal data MUST NOT appear in diagnostic logs
  or telemetry. Diagnostics MUST use non-identifying error codes and states.
- Specifications for stored data MUST define its storage location, retention period,
  and deletion mechanism for both extension-managed and server-managed records.
  Indefinite retention by default is prohibited.
- Deletion claims MUST distinguish extension-managed data from copies retained in an
  external conversation or clipboard. An unreachable peer's deletion MUST NOT be claimed
  as complete without evidence; define its local expiry and next-activation cleanup.
- Access to page content and browsing history MUST NOT be requested unless required
  for an explicitly documented user scenario.

Trust in emotional support depends on predictable handling of personal information.

### V. Verifiable Failure Behavior

Changes to networking, connection status, or security boundaries MUST include verification
appropriate to their risk. Checks MUST evaluate observable behavior rather than mirror
implementation details.

- Affected network scenarios MUST cover success, offline operation, timeouts,
  disconnection and recovery. Server-based features MUST cover unavailable/restarted
  servers, rejected room/session admission and loss of participant presence; WebRTC
  features MUST cover discovery failure where applicable.
- Session and pairing expiry MUST be checked where applicable. Changes to input handling
  or messaging MUST cover malformed data, untrusted senders and a malicious connected peer.
- Adversarial checks MUST verify that code/HTML payloads, DOM-operation requests,
  arbitrary storage/network/browser commands, invalid pixel values, oversized batches
  and message floods cannot escape the canvas/session boundary or cause unbounded work.
- Cancellation, retries, and reconnection MUST NOT create duplicate actions, concurrent
  recovery loops, or interface updates from obsolete operations.
- Interface verification MUST confirm that status text matches the actual state,
  the next action is accessible, and success is never reported falsely.
- Reproducible checks for affected behavior MUST be automated. Manual checks MUST record
  their steps and actual outcomes. Inapplicable scenarios MUST have a brief justification.

## Product and Architecture Constraints

FluffyVas is a browser extension for emotional support. Supported browsers, UI tooling,
transport architecture, server endpoints or discovery configuration, and interaction
patterns MUST be recorded in specifications and plans within the security boundaries above.
A separate server and WSS are permitted; WebRTC, STUN and manual SDP exchange are not
mandatory architectural requirements.

Plans for network features MUST describe extension execution contexts, data flow, trust
boundaries, readiness and failure conditions, and the effects of suspending and restarting
background contexts where relevant. The threat model MUST include a malicious connected
participant and a hostile host page. A browser's ability to inject an overlay MUST NOT
be described as a browser-enforced restriction to that overlay alone.
Server-based plans MUST additionally define server trust and data visibility, room/session
admission, message authority and ordering, duplicate handling, resource limits, restart
and reconnection behavior, retention and deletion. An open WSS connection to a server
MUST NOT by itself be treated as evidence that the other participant is present and the
shared canvas is synchronized; specifications MUST define and verify that readiness.

Pairing and human identity are separate from the capability limits of the data protocol.
An application backend MAY provide transport and session coordination; an account
system or independent human-identity check is not a prerequisite for peer containment.
Diagnostics MUST distinguish invitation/admission, transport, synchronization and
applicable discovery/server failures when known, without exposing sensitive data in
user messages or logs.

## Development and Review Workflow

1. Specifications MUST define user outcomes, interface states, and measurable acceptance
   criteria, including applicable failure scenarios.
2. Plans MUST be checked against all five principles. Network changes MUST document
   threats and controls with enough detail for a review traceable to code and evidence.
3. Changes MUST remain small enough to review; independent changes MUST be separated.
   Descriptions MUST explain the purpose, behavior changes, and verification results.
4. Before merging or release, network flow, permissions, data handling, the complete
   path from peer input to effects, and whether interface states match behavior MUST
   be reviewed. An AI reviewer MAY perform this review; human review or sign-off is
   not required. The review MUST record its source revision, scope, supporting code/test
   evidence, findings and unresolved limitations. Passing tests alone MUST NOT be
   described as a complete review or as observations that were not actually performed.
5. A constitutional violation, escape from the canvas/session capability boundary,
   execution of untrusted code, or sensitive data disclosure MUST block merging and
   release until corrected and verified again.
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

On 2026-11-29, the project owner authorized v3.0.0 to allow AI security review without
mandatory human sign-off. This removes the reviewer qualification imposed by v2.0.0;
all capability, privacy, verification and release-observation requirements remain in
force. Existing review evidence may satisfy the amended workflow when its source,
scope, findings and limitations are documented. Dependent status documents must reflect
the changed gate without claiming missing physical or usability observations.

On 2026-11-29, the project owner authorized v4.0.0 to permit a separate server and WSS
in place of mandatory direct WebRTC and manual description exchange. This is an
incompatible redefinition of the transport/admission rule, not an exemption from peer
containment, page isolation, message validation, privacy or truthful status requirements.
The migration specification, plan, contracts and tasks must define the chosen server
design, data handling and verification before implementation. Existing WebRTC artifacts
remain the record of that design; its tests and review do not establish WSS compliance.
This amendment changes governance only and does not implement or deploy a server.

**Version**: 4.0.0 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-11-29
