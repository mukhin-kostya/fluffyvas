# Six-character invitation review — 2026-12-02

## Scope and source

The owner requested exactly six uppercase English letters/digits and five-minute expiry.
Reviewed source: base `0f6a2ae`, stable source patch
`097bfae454439f5f0f72e6b98a3c6593396fe802` over server/src, shared and src.
Deployment/source revision and public observations are recorded in the follow-up below.
The review was performed by the implementing AI; no human sign-off is claimed.

## Findings and controls

| Path | Reviewed outcome |
| --- | --- |
| shared/invitation.ts, primitives.ts | Cryptographic bytes supplied by the platform; rejection sampling avoids modulo bias over36 symbols. Canonical output is6 uppercase ASCII letters/digits. Input normalizes only outer ASCII whitespace/case after validating the ASCII alphabet. Token schemas remain32-byte capabilities. |
| grants.ts, admission.ts | Domain-separated code hash derives a public room locator. Atomic preparation rejects locators already held by rooms/prepares/end markers. An exact cached request retains its grant/deadline. Old creation authorization cannot recreate consumed authority. New member tokens remain independent. |
| socket.ts | Initial create.prepare and room.join share one Endpoint-owned bucket: burst16, refill1/second across sockets/sources. Both paths are covered because collision rejection could otherwise become a code-existence oracle. Rejection sends correlated RATE_LIMITED before room effects. Duplicate frame replay does not spend another token. Resume/drawing/Leave retain separate budgets. |
| expiry.ts, records.ts, room.ts | New waiting invitation expiry is creation+300000ms; reads/resume do not extend it. Waiting records from the old ten-minute format are capped to the same five-minute deadline. Old stored timestamps remain readable so established memberships are not rejected merely for this field. Recovery stays ten minutes after fresh mutual contact. |
| room-journal.ts, room-record.ts, coordinator.ts | Pending intent expires conservatively; the creator retains the code only in trusted storage. A saved grant must match the pending code hash/derived locator. Collision rejection clears the uncommitted local intent; storage failure stays explicit. A server-rate rejection cannot leave a knowingly unadmitted guest intent active. Old long pending codes fail validation and are cleared. |
| popup and closed runtime/service schemas | Output/result schemas require the canonical6-character code and remaining time<=300000ms. UI explains five-minute expiry and replacement of old long invitations. No code enters URLs, page-readable content or diagnostics. Permission, sender, drawing and page-isolation boundaries are unchanged. |

No unresolved escape from the canvas/session capability boundary was found in the
changed flow. The code is a lower-entropy bearer invitation (36^6 possibilities), not
account authentication or proof of a person's identity. It can eventually be sampled
again after all locator reservations/markers expire; fresh member tokens and grant
validation still separate sessions. A service-wide quota can delay legitimate creation
or joining under attack; authenticated recovery and Leave remain available separately.

## Local verification

The full functional pipeline passed during implementation:38 unit,46 service with4
Linux-only skips,1 integration,25 native contracts,33 browser scenarios and2 scripted
upgrades, plus packaging and both audits. After the final shared-budget/compatibility
review, all four type checks,38 unit cases and47 service cases passed again (4 Linux-only
skips), and both production builds/audits passed. New focused checks cover exact
five-minute expiry, unchanged deadline after resume, near-expiry admission, old stored
waiting deadlines, collision rejection, canonical encoding/sampling, budget exhaustion
across peers and prepare/join, duplicate suppression and separate Leave capacity.

Expiry-boundary tests use controlled clocks; no new real five-minute elapsed observation
or physical-computer/participant observation is implied. Existing provider/privacy and
real-network acceptance gaps remain as recorded in deployment evidence.

## Deployed source and public acceptance

Implementation revision: **122912229510396dc219e8473f39864f12665137**, committed and
pushed before deployment. The VDS now records that source revision. All30 deployed
backend bundles/server/shared source files match the release SHA256 manifest. The
candidate configuration check passed as the service user before switching, and the
backend restarted with normal loopback TLS verification. The grant key and the single
shared extension Origin configuration were preserved. Rollback contains code only;
no canvas database or memory snapshot was copied. nginx/TLS configuration was unchanged.

The audited production build for `https://fluffyvas.site` passed the real public WSS
probe with two different package paths/profiles: displayed code matched `[A-Z0-9]{6}`,
remaining time was positive and at most300 seconds, lowercase entry joined successfully,
both participants drew and received confirmation, and Leave was acknowledged. A final
read-only check found0 live rooms, both services active and the existing static HTTPS
site returning200. `dist/extension` is rebuilt for the same public origin/shared ID.

GitHub API checks at recording time returned no matching workflow run for this new
implementation revision and no commit statuses; a green CI result is not claimed for it.
The earlier successful run for `0f6a2ae` covers shared extension identity only and is
not evidence for this invitation change. The local four Linux-only skips therefore
remain explicit despite the actual Linux deployment/public functional check succeeding.
