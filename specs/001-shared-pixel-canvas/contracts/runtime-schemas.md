# Exact Extension Runtime Schemas v1

This is the normative finite runtime schema registry for [extension-ui.md](extension-ui.md).
It is separate from the peer wire protocol. No peer message is a runtime command.
All listed fields are required, including explicit `null` values; no additional fields,
implicit defaults, coercion, arbitrary maps, executable values or inherited properties
are accepted. A union accepts exactly one listed variant. Each endpoint validates every
incoming request, response and event before accessing payload values or applying effects.

## Primitive and Structural Bounds

| Name | Exact representation |
| --- | --- |
| `U53` | Integer 0 through 9,007,199,254,740,991; no fractional/non-finite numbers |
| `Positive` | `U53` excluding zero; overflow closes the local channel before reuse |
| `Id` | Canonical unpadded base64url of exactly 16 random bytes, 22 characters |
| `Capability` | Canonical unpadded base64url of exactly 32 random bytes, 43 characters |
| `Position` | Exact `{x, y}`; finite numbers in [0, 1], normalized against available viewport travel |
| `Palette` | Integer 0 through 7, matching the data-model palette |
| `Cell` | Exact `{index, color}`; index integer 0–4095, color `Palette` |
| `Cells` | Array of 1–128 `Cell` objects, unique cell indices, ascending index order |
| `Code` | Generated output string beginning `FV1:`, at most 96 KiB UTF-8; canonical manual-pairing encoding |
| `PastedCode` | Any string at most 96 KiB UTF-8, including empty/bad-prefix text; parsed only by the coordinator under manual-pairing limits |
| `Lease` | Exact `{leaseId, expiresInMs}`; `leaseId: Capability`, integer `expiresInMs` 0–5000 |
| `Preferences` | Exact `{position, color}`; position `Position`, color `Palette` |

The object/array root is depth 1. Reject before descending beyond depth 8; each object
has at most 24 own keys, keys are at most 32 ASCII characters and each array has at most
128 elements. Bound the whole walk to 1,024 values/containers, except that no exception
is needed for a 4,096-character pixel string. No cycles, accessors, symbol keys, `__proto__`,
`prototype` or `constructor` keys are allowed. Strings are at most 256 UTF-8 bytes unless
they are the explicitly named `code` or `pixels` field. Validate structure with an iterative
bounded walk before normalization, hashing, object spreading or serialization; do not
first copy an arbitrary incoming object. Then enforce the exact per-type schema and
UTF-8 JSON size, rejecting oversized inputs before allocating output/state copies.

Control envelopes are at most 4 KiB, canvas-bearing `view.state`/`coordinator.state` events
and view.read results at most 16 KiB, and an
allowlisted code command/result at most 100 KiB including its envelope (the code itself
still has the 96 KiB cap). Incoming pairing commands use PastedCode rather than generated Code: a bad prefix or
invalid base64 is a pairing error and counts toward the invalid-import window, not a
malformed runtime envelope. The popup must not reject bounded syntactically invalid text
before that accounting. The coordinator bounds raw input before trimming only outer ASCII
space/tab/CR/LF and parsing; no embedded/decoded offer normalization changes its hash.
Before posting, the trusted popup checks both the raw 96 KiB input cap and the 100 KiB
serialized-envelope cap using a bounded escaping-aware size calculation. Backslashes or
control characters may exceed the envelope cap even when raw text fits. If either cap
would be exceeded, it posts only pair.rejectOversized below, carrying no rejected text,
so that import counts once; it never constructs/posts an oversized runtime body. This is
a pairing input error rather than a malformed-runtime-Port error.
The larger cap applies only to exact popup/worker/offscreen
pairing routes. A shell/overlay never obtains the exception. Chrome's own serialization
is not the application's validator: the application still bounds the received object.

## Numbered Envelope and Local Deduplication

Every runtime envelope has exactly:

`{v, type, channelId, messageNo, replyTo, payload}`

- `v` is integer 1. `type` is one literal from the tables below.
- `channelId` is the receiver-issued `Id` for this authenticated native runtime Port;
  it is `null` only on the initial `runtime.open` request. It is not proof of identity.
- `messageNo` is `Positive`, increasing independently in each sending direction.
  Each direction begins at 1, including opening/result messages. New messages must be
  contiguous. A retry repeats the original number and entire normalized envelope.
- `replyTo` is `null` for requests/events and the matching request's `messageNo` for
  `runtime.result` or `coordinator.result`; no uncorrelated result is accepted.
- `payload` matches exactly the type's shape. Actual Chrome sender/Port identity and
  bound lease determine authorization; claimed identifiers never replace those checks.

A worker-owned exact `runtime.open` result establishes the channel. An exact repeat of
the original opening envelope (including null channelId and messageNo 1) on that same
native Port is handled by its retained opening record and can replay only its original
cached result, without allocating a channel, reserving another slot or refreshing a
capability deadline. This narrowly scoped duplicate check precedes the established-channel
ID check. Any changed opening envelope or newly numbered open on an established Port is
invalid; a new native Port must perform a fresh authorized handshake. Keep at most one
opening digest/result reference per channel in addition to the bounded recent window;
if its result has been evicted, discard the duplicate without allocating or executing.
An overlay must first receive its shell bootstrap and include that capability in
runtime.open. W validates the capability's parent-document/current-tab binding and the
actual child sender before reserving an authorized-channel slot. It reserves the still
unconsumed capability to that exact child/Port until view.mount consumes it, never beyond
its original five-second deadline. Web-accessible frames without that proof are rejected
immediately, receive no authorized channel, and cannot fill the eight-channel budget.
Unauthenticated opens retain no application cache or lease; admit at most 32 opening
messages/second globally with burst 64, dropping excess without an application queue.
Port loss invalidates any pending reservation. The worker authenticates its own offscreen Port using the exact local URL
and extension sender before either endpoint admits coordinator messages. Context kind
is checked against actual sender, not trusted from the opening payload.

Each receiver retains its high-water message number, the last 128 accepted normalized
message digests and at most 16 response envelopes within a total 256 KiB response budget
per channel. Mark a new number in-flight before executing its effect; concurrent identical
requests join that operation. A retained exact duplicate applies no effects and can replay
only its original cached response with the original response number. A changed retained
number is invalid. A number below the retained digest window is discarded without effects
or an invented historical comparison. Duplicate responses/events never produce replies.
The application never turns a duplicate into a newly numbered action.

Keep at most 16 in-flight local requests per channel; bound authorized channels to eight
per worker instance. Channels cannot acquire a second active view. Bound each sender to
500 runtime messages/second with a burst of 1,000; all duplicates count toward the limit.
Over-limit, malformed, unauthorized or out-of-order local traffic closes that local Port
and revokes its view lease, without disconnecting an otherwise healthy RTC peer. A trusted
endpoint reports a fixed local error where possible; never echo rejected values.

On worker/endpoint restart or Port loss, discard channel credentials, caches and leases.
Old channel IDs are never accepted on a replacement Port. Lock old views and establish
fresh channels/mounts, fetch current status/confirmed state, and use existing session,
one-pending-negotiation and durable actor-counter barriers. An unknown outcome becomes
`OUTCOME_UNKNOWN`; do not silently reissue the previous action under a new number. A user
may make a new explicit intent after state reconciliation. This fails closed across a
crash rather than claiming transport-level exactly-once execution across destroyed state.
No channel replay record, code or response is persisted in preferences. Clear code-bearing
cached outcomes and related request digests when their exchange completes, fails, is
cancelled or expires; clear session canvas outcomes/digests on Leave/expiry. Keep only
non-secret channel number bookkeeping for such cleared entries; old numbers still cannot
repeat an effect. Retention never exceeds the underlying resource lifetime.

## Request Registry

`{}` means an exact empty object. `P` means exact popup; `S` a registered current top-frame
shell; `V` the active bound overlay child; `W` worker; `O` exact offscreen coordinator.
Only W accepts these UI requests. Popup operations require a local control action where
they change pairing, session, permission or preferences. V operations additionally require
its live lease; S cannot write a color or request session/canvas state.

| Type | Sender | Exact payload | Success result |
| --- | --- | --- | --- |
| `runtime.open` | P/S/O | `{kind}`; kind literal `popup`, `shell` or `offscreen`, matching sender | `{channelId: Id}` |
| `runtime.open` | V before lease | `{kind: "overlay", mountCapability: Capability}`; validated and reserved to actual child/Port | `{channelId: Id}` |
| `pair.create` | P | `{consent: true}` | `CodeResult` |
| `pair.readCode` | P | `{}` | Existing `CodeResult`; EXPIRED_CODE if no exportable pending code |
| `pair.acceptOffer` | P | `{code: PastedCode, consent: true}` | `CodeResult` |
| `pair.acceptReply` | P | `{code: PastedCode}` | `{accepted: true}` |
| `pair.cancel` | P | `{}` | `{accepted: true}` |
| `pair.resumeOffer` | P | `{}` | `CodeResult` |
| `pair.resumeReply` | P | `{code: PastedCode}` | `CodeResult` |
| `pair.rejectOversized` | P | `{}` | No success; INVALID_CODE, or RATE_LIMITED if already blocked |
| `view.register` | S | `{}` | `{mountCapability: Capability, position: Position}` |
| `view.mount` | V before lease | `{mountCapability: Capability}` | `Lease` |
| `view.renew` | V | `{leaseId: Capability}` | `Lease` |
| `view.detach` | V | `{leaseId: Capability}` | `{accepted: true}` |
| `draw.propose` | V | `{leaseId: Capability, sessionId: Id, generation: U53, cells: Cells}` | `{accepted: true, actorCounter: Positive}` |
| `preferences.read` | P/V | `{}` | `Preferences` |
| `preferences.read` | S | `{}` | `{position: Position}` |
| `preferences.commit` | P/V | `PreferenceCommit` | `Preferences` |
| `preferences.commit` | S | `{target: "position", position: Position}` | `{position: Position}` |
| `session.retry` | P/V | `{}` | `{mode}`; mode `existing-path`, `manual-exchange` or `fresh-pairing` |
| `session.leave` | P/V | `{}` | `{accepted: true}` |
| `site.requestAccess` | P | `{}` | `{requested: true}` |
| `view.read` | P/V | `{}` | `ViewState` |

`CodeResult` is exactly `{kind, code, expiresInMs}`: kind is `offer`, `answer`,
`resume-offer` or `resume-answer`, code is `Code`, expiresInMs integer 0–600000 and never
beyond the current invitation/recovery deadline. Its kind must match the generating
request; pair.readCode returns any of the four kinds according to the existing exchange.
pair.readCode is read-only and may run when the exact trusted popup reopens. It never
creates/retries an exchange, consumes generation admission, renews a deadline or accesses
the clipboard. It returns the same pending code from offscreen memory only while that
exchange is exportable and unexpired. Shells, overlays and peers cannot call it. Its
code-bearing results use the existing code-scope cache bounds and terminal clearing;
no popup code is persisted in preferences or sent in general view-state events. Both
`pair.acceptReply` and `pair.resumeReply` accept the matching incoming answer/offer only
in their documented local phase: resumeReply accepts a resume-offer and generates the
resume-answer; the owner imports that resume-answer through pair.acceptReply.

`pair.rejectOversized` is a fixed local report from the paste control, carrying none of
the rejected input. The coordinator counts it as one invalid import under the same rolling
window and returns only INVALID_CODE or RATE_LIMITED. Numbered retries do not count again;
this cannot disconnect an established pair or change any network/session state. No other
caller or arbitrary reject-reason/counter value is accepted.

`PreferenceCommit` has exactly one of these shapes:

- `{target: "position", position: Position}`;
- `{target: "color", color: Palette}`;
- `{target: "both", position: Position, color: Palette}`.

There is exactly one preference-write verb: `preferences.commit`. `preferences.set` is
unknown and rejected, with no alias. O and peer-derived data have no preference-write
permission. Worker derives write provenance from the authorized local channel/control;
an O-supplied flag cannot create a local action. A shell may read/write only position.
Color changes require Connected/readiness where the palette is locked by the spec;
position can change while drawing is locked. User interaction never comes from host-page
messages. Coordinates are local values, never copied from peer cells or session fields.

The worker/coordinator allocates and reserves the actor operation counter for an admitted
`draw.propose`; the frame cannot choose or reset the durable counter. Envelope deduplication
prevents duplicate local intents, while the peer protocol's operation counter separately
prevents duplicate committed pixels. An accepted result means admitted as pending, not
delivered/confirmed. Leave remains idempotent and available while other actions are pending.

`site.requestAccess` derives only the current focused tab ID from local browser context;
its payload cannot name an origin, tab, URL or permission. On explicit popup action use
Chrome 133+ `permissions.addHostAccessRequest({tabId})`; Chrome presents the current-site
request and acceptance grants persistent top-origin access. This response means requested,
not granted. The worker checks effective host access before injection and on permission
changes. There is no `activeTab`, `tabs` or history permission, and no temporary access is
used to bypass a denied/revoked persistent grant. Restricted/unavailable requests produce
a safe error; if the browser does not identify the reason, the UI says access is unavailable
rather than claiming a known cause. Never recreate a request in background after refusal
or cross-origin navigation; another explicit action is necessary.

## Worker–Coordinator Registry

Only W may send `coordinator.command` to O. Payload is exactly
`{requestKey, source, command}`: requestKey is `{channelId: Id, messageNo: Positive}` from
the validated initiating UI request, source is literal `popup` or `overlay`, and command
is one closed variant `{type, payload}` for pair.create, pair.acceptOffer, pair.acceptReply,
pair.cancel, pair.resumeOffer, pair.resumeReply, pair.rejectOversized, draw.propose,
session.retry, session.leave or view.read, with exactly the request schema above. Worker constructs the variant from
normalized validated values; it never forwards an arbitrary incoming object. O checks
source/command compatibility and session/phase/counter bounds independently. No generic
method name, destination, database key or callable API is part of this contract.

Only O may send `coordinator.result` to W. Payload is exactly
`{requestKey, requestType, outcome}`; requestKey is the original pair, requestType the
matching command literal, and outcome exactly `{ok: true, result}` with the registry's
success result or `{ok: false, code: ErrorCode}`. For coordinator view.read only, the
success result is `CoordinatorState`; W supplies its own local preferences/lease to make
the UI `ViewState` result. replyTo matches coordinator.command's messageNo. O may also
send `coordinator.state` with exact `{state: CoordinatorState}`. W routes only a newly
constructed, destination-appropriate view state to authenticated UI channels; O cannot
select an arbitrary recipient or request preference/permission operations.

Only W sends `runtime.result` to the initiating UI channel. Its payload is exactly
`{requestType, outcome}`, with matching type and the same success/error union. Only W
sends `view.state` to P/V; payload is exactly `{state: ViewState}`. Only W sends `view.place`
to the current S with exact `{position: Position}`, constructed from its local preference
store, and `view.revoke` to S/V with exact `{reason}` where reason is `permission-removed`,
`inactive-view`, `document-changed`, `lease-expired` or `channel-closed`. These events have
replyTo null and use the same numbered/validated envelope; they grant no new capabilities.
Revoke removes only the shell's retained overlay element, invalidates the child lease and
clears its buffers. Native Port loss has the same local cleanup without waiting for an
event. Local position changes reach a current shell only through view.place, never through
a peer-derived O message. Results/events are
validated by the recipient too. A pending command emits no fabricated success; it ends
within the relevant 30-second work budget or local immediate-operation timeout of two
seconds, with status reconciliation if outcome is unknown. No automatic replay follows
that timeout. Pairing human waiting remains separate from those budgets.

## Canvas and Status Output Schemas

`CanvasSnapshot` is exactly `{sessionId, generation, revision, pixels}`: sessionId `Id`,
generation/revision `U53`, pixels exactly 4,096 ASCII characters `0`–`7`, row-major.
`CanvasDiff` is exactly `{sessionId, generation, baseRevision, revision, cells}` with IDs
and counters as above, revision exactly baseRevision + 1 and cells `Cells`. A renderer
accepts a diff only against its matching session/generation/base; otherwise it locks and
requests a fresh snapshot. A sync jump or larger local revision change uses a snapshot.
No remote digest or ACK grants renderer authority.

A Lease result never establishes a deadline relative to response receipt. W keeps its
issuance-based monotonic deadline; the child conservatively clamps its deadline to the
original view.mount/view.renew request's local issue time plus expiresInMs. A response
received after that bound leaves the child locked. Replayed cached Lease results cannot
restart either timer or renew authority. Before edits and after suspension, check both
this local bound and peer readiness.

`SessionStatus` is exactly:

| Field | Exact value |
| --- | --- |
| `state` | `not-connected`, `gathering-offer`, `waiting-for-reply`, `gathering-reply`, `waiting-for-owner`, `connecting`, `synchronizing`, `connected`, `reconnecting` or `error` |
| `error` | `ErrorCode` or null |
| `siteAccess` | `granted`, `not-granted`, `unsupported`, `unknown` or `no-active-page` |
| `drawingEnabled`, `paletteEnabled` | Booleans derived locally; true only with peer readiness and an active granted view |
| `retryMode` | `none`, `existing-path`, `manual-exchange` or `fresh-pairing` |
| `retryRequiresAction` | Boolean; true after protocol violation, with no automatic reconnect |
| `proofExpiresInMs` | Integer 0–5000, remaining validity of the locally verified peer proof at construction; zero unless the retained protocol state also permits readiness |
| `recoveryRemainingMs`, `codeRemainingMs` | Integers 0–600000; separate lifetime indicators, never new retention |
| `generationWaitMs`, `invalidImportWaitMs` | Integers 0–60000, reflecting the separate rolling rate-limit counters |
| `pendingCells` | Integer 0–512; pending changes are never labeled confirmed |
| `recoveryRole` | `owner`, `guest` or null; locally retained role, for selecting the correct manual recovery controls; never peer-supplied UI authority |
| `discardedUnconfirmed` | Boolean; fixed local explanation if recovery discarded work |

`ViewState` is exactly `{canvas, status, preferences, lease}`. canvas is null or exactly
one `{kind: "snapshot", value: CanvasSnapshot}` / `{kind: "diff", value: CanvasDiff}`;
status `SessionStatus`, preferences `Preferences`, lease `Lease` or null. For popup,
canvas and lease are always null; popup has no reason to receive drawing buffers.
`CoordinatorState` is exactly `{canvas, status}` with the canvas union above and a
SessionStatus whose siteAccess is unknown and drawing/palette flags are false. O sends
no preferences/lease. W obtains preferences from its own local store and combines them
with actual permission and live view authority before UI output; O fields cannot replace
those local values. For an unbound/revoked child,
no ViewState is sent and its old lease locks locally; the shell receives no ViewState.
Pending rendering is kept locally by the submitting frame and reconciled against typed
status/confirmed output; it cannot alter the confirmed snapshot. On returning views send
a fresh snapshot before any diff or enabled-input status.

Only a correlated view.read result may establish or renew a consumer's peer-proof
deadline using proofExpiresInMs. Each receiver derives a conservative monotonic deadline from its own
request issuance plus that remaining duration, never from response receipt. The worker
first obtains a correlated coordinator view.read, clamps the duration against its own
request deadline, and subtracts elapsed time before constructing the child result.
Unsolicited coordinator.state/view.state events may lock or update confirmed pixels but
cannot extend a ready deadline or unlock input. Popup/child must check this deadline
before rendering Connected or accepting input, including after suspension; poll/read
fresh status while active. The independent view lease may remain live for locked controls.

`ErrorCode` is exactly one of: INVALID_MESSAGE, UNAUTHORIZED, CHANNEL_CLOSED,
OUTCOME_UNKNOWN, BUSY, RATE_LIMITED, INVALID_CODE, WRONG_OFFER, EXPIRED_CODE,
STALE_ATTEMPT, SELF_PAIRING, ALREADY_PAIRED, ANSWER_ALREADY_SELECTED, IDENTITY_MISMATCH,
IDENTITY_UNAVAILABLE, GATHERING_FAILED, DIRECT_CONNECTION_FAILED, RECOVERY_EXPIRED,
STATE_MISMATCH, STORAGE_FAILED, PROTOCOL_VIOLATION, CAPACITY_REACHED, SITE_ACCESS_REQUIRED,
SITE_ACCESS_UNAVAILABLE. Fixed locally bundled English copy maps those values; no peer
string, rejected field, code, SDP, address, URL or HTML is interpolated into an error.

## Single-Use Frame Bootstrap

The only accepted parent-window message is exactly
`{v: 1, type: "view.bootstrap", messageNo: 1, mountCapability: Capability}`. The child
uses it only for the gated `runtime.open` / `view.mount` handshake through its separately
authenticated runtime channel.
Check the retained parent Window/source relationship and the exact extension target
origin on send. The parent's claimed origin is not sufficient authorization: W validates
the single-use capability and actual child sender as described in extension-ui.md.
The child opens its runtime Port only after receiving the capability; opening reserves it
for that exact child and view.mount consumes it. Consume at most once; repeated exact
bootstrap input cannot repeat mount or refresh its five-second deadline. Any other page-window message is ignored without a privileged
response. No resize, paint, preference or runtime command is accepted over postMessage.

## Required Contract Checks

Before implementation acceptance, cover every registry variant with valid/invalid fields,
unknown type/extra keys, wrong sender, depth/size/rate limits and stale context. Duplicate
pair, draw, preferences, Retry and Leave commands must not repeat effects; changed retained
numbers must fail. Disconnect/restart worker during an uncertain command and verify fresh
binding/state reconciliation with no implicit resubmission. Test full 4,096-cell snapshots,
128-cell diffs and rejection of oversized arrays, invalid palette values and wrong revisions.
Verify shell color writes/offscreen preference writes are rejected; revoked site access
removes the overlay/lease while RTC and confirmed state remain; regrant requires explicit
current-site action and fresh state/readiness. These are required future checks, not claims
that an implementation has passed.

## Research Sources

Chrome runtime objects use JSON serialization; sender validation remains necessary and
content-script requests have a lower trust level. These are browser constraints, not an
application schema guarantee. [Chrome message passing](https://developer.chrome.com/docs/extensions/develop/concepts/messaging).

Chrome documents current-site host requests from version 133, persistent top-origin access
on acceptance, and permission-change notifications. Those APIs support this local explicit
grant flow without an arbitrary-origin runtime request. [Chrome permissions API](https://developer.chrome.com/docs/extensions/reference/api/permissions).
