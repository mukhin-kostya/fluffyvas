# Extension Runtime and UI Contract v2

This finite local registry is separate from [WSS service frames](service-protocol.md).
Never forward a raw service object to a browser API or treat its type as a local command.
Remove the offscreen context and coordinator.command/result/state wrapper entirely.

## Native authority and structure

Only the worker owns sockets, member secrets, admission journals and SQLite-independent
local state. Popup P is the exact extension popup URL. Shell S is an authorized current
HTTP/HTTPS top-frame document. Overlay V is the exact extension child URL with a consumed
parent/document-bound mount capability and active lease. Native sender ID, origin, frame,
document lifecycle, tab/window focus and lease checks precede admission. No externally
connectable endpoint. Host-page messages cannot claim P/V authority.

Local envelopes are exactly `{v,type,channelId,messageNo,replyTo,payload}`, v=2. Use the
existing numbered per-native-Port protocol: initial runtime.open has null channelId,
messageNo1/replyTo=null; established frames use the receiver-issued Id. Counters increase
contiguously per sending direction, and replies correlate by replyTo. At most8 authorized
channels,16 in-flight requests with one reserved Leave slot,128 recent digests and16
cached results within256KiB/channel. Invalid/forged/flooded local traffic closes that Port
and revokes its view, not an unrelated healthy room. Opening admission remains32/s burst64.

Bound local objects before hashing/copying/posting: depth8,24 own keys/object,128 entries/
array,2048 values, no cycles/accessors/prototype/symbol/unknown fields. All numbers are
finite; integer types follow service primitives; Position coordinates alone are finite
fractions0..1. Control/results <=4KiB; canvas-bearing state/read results <=16KiB. Strings
<=256 bytes except exact4096-digit pixels/confirmedPixels. Invitation input cap256 bytes
includes raw UTF-8 before normalization. No legacy96KiB SDP exception.

## Request registry

Exact empty object means no keys. Cells here are1..128 unique ascending objects
`{index:0..4095,color:0..7}`; convert only after validation to the service tuple form.

| Type | Sender | Exact payload | Exact success |
| --- | --- | --- | --- |
| runtime.open | P/S | {kind:popup-or-shell} matching sender | {channelId:Id} |
| runtime.open | V | {kind:overlay,mountCapability:Token} | {channelId:Id} |
| room.create | P | {consent:true} | InvitationResult |
| room.join | P | {invitation:String<=256bytes,consent:true} | {accepted:true} |
| room.readInvitation | P | {} | InvitationResult |
| room.rejectOversized | P | {} | No success; INVALID_INVITATION or RATE_LIMITED |
| room.cancel | P | {} | LeaveResult |
| session.retry | P/V | {} | {accepted:true} |
| session.leave | P | {} | LeaveResult |
| draw.propose | V | {leaseId:Token,roomId:Id,roomEpoch:Positive,cells:Cells} | {accepted:true,actorCounter:Positive} |
| view.register | S | {} | {mountCapability:Token,position:Position} |
| view.mount | V before lease | {mountCapability:Token} | Lease |
| view.renew / view.detach | V | {leaseId:Token} | Lease / {accepted:true} |
| preferences.read | P/V | {} | Preferences |
| preferences.read | S | {} | {position:Position} |
| preferences.commit | P/V | PreferenceCommit | Preferences |
| preferences.commit | S | {target:position,position:Position} | {position:Position} |
| site.requestAccess | P | {} | {requested:true}; verifies existing optional host permission and mounts only the current document; no permission prompt from the worker |
| view.read | P/V | {} | ViewState |
| canvas.visibility.read | P | {} | {enabled:Boolean} |
| canvas.visibility.set | P | {enabled:Boolean} | {enabled:Boolean} |

`Position={x:Number0..1,y:Number0..1}`, `Preferences={position:Position,color:U53<=7}`;
`PreferenceCommit` is exactly one of {target:position,position}, {target:color,color},
{target:both,position,color}. No alias/set operation. Shell cannot write color; local
palette changes require current two-member readiness. Placement remains available locked.

`Lease={leaseId:Token,expiresInMs:U53<=5000}`. `InvitationResult={invitation:Invite|null,
expiresInMs:U53<=300000}`; null requires expiresInMs0. Create success is non-null. Read
returns only the SAME still-exportable creator invitation after reconciling uncertain
state, never a new invitation. Invites use the service's exact6-character uppercase A–Z/0–9 display form.
`LeaveResult={localCleared:true,remoteDeletion:acknowledged-or-unconfirmed}`; failure to
clear locally is an error, never a successful localCleared claim. End result can be
unconfirmed with a finite expiry explanation. No reusable credential is returned to UI.

`roomEpoch` is the current durable local data connectionAttempt, fencing old views after
replacement. Worker derives and durably reserves operation counters; callers cannot
choose them. draw success means local bounded admission, not service acceptance/delivery.
No arbitrary storage key, host operation or permission value is present in this registry.

## Output registry

| Type | Exact payload | Destination |
| --- | --- | --- |
| runtime.result | {requestType:one-request-literal,outcome:Outcome} | Initiating native channel |
| view.state | {state:ViewState} | Exact popup or currently leased overlay |
| view.place | {position:Position} | Current bound shell/overlay |
| view.revoke | {reason:inactive-view-or-document-changed-or-permission-removed-or-lease-expired-or-channel-closed} | Retiring view |
| view.bootstrap | {mountCapability:Token} | Existing constrained shell-to-child bootstrap only |

Bootstrap is the separate exact `{v:2,type:"view.bootstrap",messageNo:1,mountCapability:Token}`
shell-to-child message, not a native-Port envelope with an established channelId. Its
native sender/document reservation and five-second one-use capability gate remain mandatory.

Outcome is exactly {ok:true,result:request-specific-success} or {ok:false,code:LocalError}.
LocalError is service Error plus INVALID_INVITATION, STALE_ATTEMPT, INVALID_MESSAGE,
UNAUTHORIZED, CHANNEL_CLOSED, BUSY, SITE_ACCESS_REQUIRED, SITE_ACCESS_UNAVAILABLE.
Only fixed local English copy is displayed; remote strings/exceptions cannot become HTML.

`ViewState={canvas:Canvas|null,status:Status,preferences:Preferences,lease:Lease|null}`.
Popup always receives canvas=null and lease=null. Shell never receives ViewState or
invitation data. Overlay canvas is a typed current snapshot only:
`Canvas={roomId:Id,roomEpoch:Positive,revision:U53,hash:Hash,pixels:Pixels,
confirmedRevision:U53,confirmedHash:Hash,confirmedPixels:Pixels}`. The current accepted
and confirmed grids permit visible pending differentiation; no history/archive is exposed.
Returning views receive a snapshot rather than a fragile replay chain.

Status has exactly:
- state: not-connected/creating/waiting/joining/synchronizing/connected/reconnecting/error;
- error: LocalError|null;
- siteAccess: granted/not-granted/unsupported/unknown/no-active-page;
- drawingEnabled, paletteEnabled, retryRequired, discardedUnsent: Boolean;
- proofExpiresInMs:U53<=5000;
- invitationRemainingMs:U53<=300000; recoveryRemainingMs:U53<=600000;
- generationWaitMs, invalidJoinWaitMs:U53<=60000;
- pendingCells:U53<=512;
- deletion: none/local-only/acknowledged/failed.

Drawing/palette true requires an active lease, fresh correlated proof, membership and
current roomEpoch. Popup flags stay false. UI read issuance conservatively anchors proof;
an unsolicited state event cannot refresh a lease. Clear obsolete state-derived alerts
when their authoritative error disappears; local rejected-input errors remain readable
until the next intent. State transitions and pending outcomes use text, not color alone.

## Cache, invitation and terminal behavior

Sensitive result scopes are explicit: invitation(create/read/join), session(view.read,
view.state/draw.propose), or control. Completion/cancel/failure/expiry clears invitation
results/request digests; Leave/expiry clears session results. Pending cleared results
cannot restore invitation or canvas content, while non-sensitive control acknowledgements
and fixed errors may finish. This applies to typed result shapes, not the old `code` key
heuristic. Old message numbers remain spent after content-bearing cache eviction.

Popup close clears its fields/Port only. The worker retains a valid current invitation
in its private journal and restores it through readInvitation on reopen, with unchanged
countdown. No automatic Copy or clipboard read. Cancel/Leave increments local intent
before asynchronous work; delayed reads/create/join/state replies cannot repopulate fields.
Ordinary idle reads preserve newly typed unsubmitted input. Terminal errors retire managed
input/output; no code survives in DOM, prefs, diagnostics or caches after its lifetime.

After worker/whole-browser restart, reopen fresh native channels/views and reconcile the
saved member/pending intent with the service before displaying readiness. Do not silently
resend unknown create/join/draw effects. Expired or unsafe storage purges before rendering.
Fresh overlay permission requests remain explicit, separate from room connection state;
permission loss removes the view without ending room/retention.

Implementation clarification (T075): `PARTNER_UNAVAILABLE` is a finite error/status code. On a live authenticated service connection it means the other selected member currently has no usable connection; it does not assert why that participant disconnected. Negative presence results preserve this known absence until a new synchronization/readiness result supersedes it. Service reachability failures use their own code; unknown causes remain unknown. Superseded transport feedback clears on authoritative recovery/termination; current rejected-input feedback remains until the next intent or terminal clearing.


Site-permission clarification (2026-12-02): the trusted popup button calls the native
permissions.request API synchronously for its displayed current HTTP(S) origin. activeTab
supports origin discovery after toolbar invocation, without granting persistent host
access. The origin is never accepted from a runtime/remote payload. The worker still
requires the optional host grant; ungranted access returns SITE_ACCESS_REQUIRED.
Denied/failed prompts remain actionable without clearing or disconnecting the room.


Popup window clarification (2026-12-02): permission-target lookup uses the normal window
owning the popup, independent of its focused flag. It never selects an unrelated
last-focused window. Background view/document authorization still requires the focused
normal window and a persistent optional host grant. No runtime payload gains a window,
origin or permission argument.


Popup simplification (2026-12-03): create/join are explicit trusted button actions without
an acknowledgement checkbox. The existing consent:true field denotes this explicit
action and remains unchanged for wire compatibility; it is not evidence that a checkbox
was shown or checked. Privacy/retention information remains in the README.

Canvas visibility (2026-12-03) is an installation-local preference, default true for
existing installations, separate from room membership and drawing readiness. Only the
popup can read/write it. A committed false value immediately revokes shell/overlay leases
and prevents every automatic or forced mount across focus, tab, navigation and worker
restart events. True remounts only the current permitted document within an admitted
two-person room. An outstanding creator invitation or failed local deletion cannot
authorize a mount. Membership arrival schedules mounting; session end revokes existing
shell/child leases. Retained recovery states may keep locked controls. Visibility is never
sent to the service/partner. Failed writes retain the last confirmed value; unreadable
stored display settings fail hidden while room recovery and popup Leave remain usable.
The overlay has no Leave command/control; popup session.leave remains authoritative.
