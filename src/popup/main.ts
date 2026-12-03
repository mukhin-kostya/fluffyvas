import './styles.css';
import { RoomRuntimeClient } from '../protocol/runtime-client.js';
import type { RoomRequest, RoomPayload, RoomViewState, LocalError } from '../../shared/runtime-schemas.js';
import { roomLabels, roomErrors } from './copy.js';
import { StatusDeadline, systemClock } from '../protocol/clock.js';
import { siteStatus, activeSiteTarget, requestSiteAccess } from './site-access.js';
import type { SiteTarget } from './site-access.js';
import { object, bool } from '../../shared/primitives.js';
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const incoming = el<HTMLTextAreaElement>('incoming'), outgoing = el<HTMLTextAreaElement>('outgoing'), consent = el<HTMLInputElement>('consent');
const proof = new StatusDeadline();
const hasActiveTab = chrome.runtime.getManifest().permissions?.includes('activeTab') === true;
let state: RoomViewState | null = null, opened = false, busy = false, polling = false, intent = 0, restoring = false, deadline = 0, actionError: LocalError | null = null;
let inputError = false;
let siteTarget: SiteTarget | null = null, siteBusy = false, siteTargetEpoch = 0;
let canvasEnabled: boolean | null = null, canvasWriting = false, canvasError = false, canvasRead = 0;
let canvasPending: boolean | null = null;
const visibilityResult = object({ enabled: bool });
const client = new RoomRuntimeClient(chrome.runtime.connect({ name: 'fluffyvas-v2' }), message => {
    if (message.type === 'view.state')
        apply(message.payload.state);
}, () => { opened = false; clearFields(); actionError = 'CHANNEL_CLOSED'; inputError = false; render(); });
function clearFields() { outgoing.value = ''; incoming.value = ''; deadline = 0; }
function render() {
    el<HTMLInputElement>('canvas-enabled').checked = canvasPending ?? (canvasEnabled === true);
    el<HTMLInputElement>('canvas-enabled').disabled = !opened || canvasWriting || canvasEnabled === null;
    el('canvas-state').textContent = canvasWriting ? 'Saving…' : canvasEnabled === null ? 'Loading…' : canvasEnabled ? 'On' : 'Off';
    el('canvas-help').textContent = canvasError ? 'Canvas visibility could not be saved or read. Reopen FluffyVas and try again.'
        : canvasEnabled === false ? 'The canvas stays hidden until you turn it on again.' : 'Show the canvas on sites you allow.';
    const s = state?.status, phase = s?.state ?? 'not-connected', retained = s?.deletion === 'failed' || phase !== 'not-connected' && (phase !== 'error' || s?.retryRequired);
    el('status').textContent = phase === 'connected' && !proof.valid() ? 'Checking the connection…' : roomLabels[phase];
    el('dot').classList.toggle('connected', phase === 'connected' && proof.valid());
    const error = actionError ?? s?.error;
    el('error').hidden = !error;
    el('error').textContent = error ? roomErrors[error] : '';
    el<HTMLButtonElement>('create').disabled = !opened || busy || retained || !consent.checked || (s?.generationWaitMs ?? 0) > 0;
    el<HTMLButtonElement>('accept').disabled = !opened || busy || retained || !consent.checked || !incoming.value || (s?.invalidJoinWaitMs ?? 0) > 0;
    const wait = Math.max(s?.generationWaitMs ?? 0, s?.invalidJoinWaitMs ?? 0);
    el('admission').hidden = wait <= 0;
    el('admission').textContent = wait > 0 ? `Try again in ${Math.ceil(wait / 1000)}s.` : '';
    el('sharing').hidden = phase === 'connected';
    el('cancel').hidden = !['creating', 'waiting', 'joining', 'synchronizing'].includes(phase);
    el('leave').hidden = phase === 'not-connected';
    el('retry').hidden = !s?.retryRequired;
    el('code-section').hidden = !outgoing.value || systemClock.now() >= deadline;
    el<HTMLButtonElement>('copy').disabled = !outgoing.value || systemClock.now() >= deadline;
    el('countdown').textContent = outgoing.value ? `${Math.max(0, Math.ceil((deadline - systemClock.now()) / 1000))}s remaining` : '';
    el('site-status').textContent = siteStatus(s?.siteAccess ?? 'unknown');
    el<HTMLButtonElement>('site').textContent = s?.siteAccess === 'granted' ? 'Show canvas' : 'Allow on this site';
    el<HTMLButtonElement>('site').disabled = !opened || busy || siteBusy || canvasWriting || !siteTarget || canvasEnabled !== true;
    el('site-origin').textContent = siteTarget?.origin ?? '';
    el('site-help').textContent = canvasEnabled === false ? 'Turn on the canvas using the switch above to show it on this site.'
        : siteBusy ? 'Approve or decline Chrome’s permission request.' : !siteTarget && !hasActiveTab
        ? 'Reload FluffyVas on chrome://extensions to apply its updated permissions, then reopen it from Chrome’s toolbar.' : !siteTarget
        ? 'Open a regular website, then click FluffyVas in Chrome’s toolbar.'
        : s?.siteAccess === 'granted' ? 'Site access is granted. Show the canvas on the current page.'
        : 'Allow access to this site in Chrome’s permission dialog. Declining keeps your room connected.';
    el('leave-help').textContent = s?.deletion === 'acknowledged' ? 'The service acknowledged deletion of this room. Copies already made outside FluffyVas remain outside its control.' : s?.deletion === 'failed' ? 'Local clearing was not confirmed. Retry Leave.' : s?.deletion === 'local-only' ? 'This device was cleared. Service deletion is unconfirmed; retained service data expires within 10 minutes of last mutual contact, or sooner before connection.' : 'Leave clears this device. When the service is unreachable, remote deletion cannot be confirmed; retained room data expires within its original deadline.';
    el('leave-help').hidden = phase === 'not-connected' && s?.deletion === 'none';
}
function apply(next: RoomViewState, issuedAt?: number) {
    if (issuedAt !== undefined)
        proof.acceptCorrelated(issuedAt, next.status.proofExpiresInMs);
    if (next.status.state !== 'connected' || next.status.proofExpiresInMs === 0)
        proof.invalidate();
    if (actionError === next.status.error || (!inputError && next.status.error === null))
        actionError = null;
    if (next.status.siteAccess === 'granted' && (actionError === 'SITE_ACCESS_REQUIRED' || actionError === 'SITE_ACCESS_UNAVAILABLE')) {
        actionError = null;
        inputError = false;
    }
    const terminal = state && state.status.state !== 'not-connected' && next.status.state === 'not-connected';
    if (terminal) {
        ++intent;
        busy = false;
        clearFields();
        actionError = null;
        inputError = false;
    }
    state = next;
    if (next.status.invitationRemainingMs === 0) {
        outgoing.value = '';
        deadline = 0;
    }
    render();
}
function showInvitation(value: {
    invitation: string | null;
    expiresInMs: number;
}, issuedAt: number) {
    if (value.invitation && value.expiresInMs > 0) {
        outgoing.value = value.invitation;
        deadline = issuedAt + value.expiresInMs;
        el('code-help').textContent = 'Send this private invitation to your partner. No reply code is needed.';
    }
    else {
        outgoing.value = '';
        deadline = 0;
    }
    render();
}
async function action<T extends RoomRequest['type']>(type: T, payload: RoomPayload<T>) {
    if (!opened || (busy && !['session.leave', 'room.cancel'].includes(type)))
        return;
    const owner = ++intent, input = incoming.value;
    busy = true;
    actionError = null;
    inputError = false;
    if (type === 'session.leave' || type === 'room.cancel')
        clearFields();
    render();
    try {
        const r = await client.request<T>(type, payload);
        if (owner !== intent)
            return;
        if (!r.outcome.ok) {
            actionError = r.outcome.code;
            inputError = (type === 'room.join' || type === 'room.create') && ['INVALID_INPUT', 'INVALID_INVITATION', 'INVITATION_UNAVAILABLE', 'SELF_JOIN', 'RATE_LIMITED'].includes(actionError);
            return;
        }
        if (type === 'room.create')
            showInvitation(r.outcome.result as {
                invitation: string | null;
                expiresInMs: number;
            }, r.issuedAt);
        if (type === 'room.join' && incoming.value === input)
            incoming.value = '';
    }
    catch {
        if (owner === intent)
            actionError = 'CHANNEL_CLOSED';
    }
    finally {
        if (owner === intent) {
            busy = false;
            render();
            void refresh();
        }
    }
}
async function refresh() {
    if (!opened || polling)
        return;
    polling = true;
    const owner = intent;
    try {
        const r = await client.request('view.read', {});
        if (owner !== intent)
            return;
        if (r.outcome.ok) {
            apply(r.outcome.result as RoomViewState, r.issuedAt);
            if (owner === intent && !busy && !restoring && !outgoing.value && (state?.status.invitationRemainingMs ?? 0) > 0) {
                restoring = true;
                try {
                    const invitation = await client.request('room.readInvitation', {});
                    if (owner === intent && invitation.outcome.ok && (state?.status.invitationRemainingMs ?? 0) > 0)
                        showInvitation(invitation.outcome.result as {
                            invitation: string | null;
                            expiresInMs: number;
                        }, invitation.issuedAt);
                }
                finally {
                    restoring = false;
                }
            }
        }
        else {
            actionError = r.outcome.code;
            inputError = false;
        }
    }
    catch {
        if (owner === intent)
            actionError = 'CHANNEL_CLOSED';
    }
    finally {
        polling = false;
        render();
    }
}
function click(id: string, callback: () => void) {
    el(id).addEventListener('click', e => {
        if (e.isTrusted)
            callback();
    });
}
async function readCanvasVisibility(): Promise<void> {
    if (!opened) return;
    const read = ++canvasRead;
    try {
        const result = await client.request('canvas.visibility.read', {});
        if (read !== canvasRead) return;
        if (!result.outcome.ok) throw new Error('VISIBILITY_UNAVAILABLE');
        canvasEnabled = visibilityResult(result.outcome.result).enabled;
        canvasError = false;
    } catch { if (read === canvasRead) canvasError = true; }
    render();
}
el<HTMLInputElement>('canvas-enabled').addEventListener('change', event => {
    if (!event.isTrusted || !opened || canvasWriting || canvasEnabled === null) return;
    const enabled = el<HTMLInputElement>('canvas-enabled').checked;
    canvasPending = enabled;
    canvasWriting = true;
    canvasError = false;
    ++canvasRead;
    render();
    void client.request('canvas.visibility.set', { enabled }).then(result => {
        if (!result.outcome.ok) throw new Error('VISIBILITY_UNAVAILABLE');
        canvasEnabled = visibilityResult(result.outcome.result).enabled;
    }).catch(() => { canvasError = true; }).finally(() => { canvasWriting = false; canvasPending = null; render(); });
});
chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.hasOwn(changes, 'canvasEnabled')) void readCanvasVisibility();
});
click('create', () => { void action('room.create', { consent: true }); });
click('accept', () => { void action('room.join', { consent: true, invitation: incoming.value }); });
click('leave', () => { void action('session.leave', {}); });
click('cancel', () => { void action('room.cancel', {}); });
click('retry', () => { void action('session.retry', {}); });
click('site', () => {
    if (!opened || busy || siteBusy || canvasWriting || !siteTarget || canvasEnabled !== true)
        return;
    if (state?.status.siteAccess === 'granted') {
        void action('site.requestAccess', {});
        return;
    }
    siteBusy = true;
    actionError = null;
    inputError = false;
    render();
    try {
        void requestSiteAccess(siteTarget).then(async granted => {
            if (granted)
                await action('site.requestAccess', {});
            else {
                actionError = 'SITE_ACCESS_REQUIRED';
                inputError = true;
            }
        }).catch(() => {
            actionError = 'SITE_ACCESS_UNAVAILABLE';
            inputError = true;
        }).finally(() => { siteBusy = false; render(); void refresh(); });
    } catch {
        siteBusy = false;
        actionError = 'SITE_ACCESS_UNAVAILABLE';
        inputError = true;
        render();
    }
});

async function refreshSiteTarget(): Promise<void> {
    const epoch = ++siteTargetEpoch;
    siteTarget = null;
    render();
    try {
        const target = await activeSiteTarget();
        if (epoch === siteTargetEpoch) siteTarget = target;
    } catch { /* Restricted/closing tabs stay unavailable. */ }
    if (epoch === siteTargetEpoch) render();
}
chrome.tabs.onActivated.addListener(() => { void refreshSiteTarget(); });
chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (tabId === siteTarget?.tabId && (change.status === 'loading' || change.url !== undefined))
        void refreshSiteTarget();
});
chrome.windows.onFocusChanged.addListener(() => { void refreshSiteTarget(); });
void refreshSiteTarget();
click('copy', () => {
    if (!outgoing.value || systemClock.now() >= deadline)
        return;
    void navigator.clipboard.writeText(outgoing.value).then(() => { el('code-help').textContent = 'Copied. Send the private invitation to your partner.'; }, () => { outgoing.focus(); outgoing.select(); el('code-help').textContent = 'Copy the selected invitation using your keyboard.'; });
});
consent.addEventListener('change', render);
function rejectOversized() {
    incoming.value = '';
    actionError = 'INVALID_INPUT';
    inputError = true;
    const owner = intent;
    if (opened)
        void client.request('room.rejectOversized', {}).then(r => {
            if (owner === intent && !r.outcome.ok) {
                actionError = r.outcome.code;
                render();
            }
        }).catch(() => { });
    render();
}
incoming.addEventListener('input', () => { if (new TextEncoder().encode(incoming.value).length > 256)
    rejectOversized();
else
    render(); });
incoming.addEventListener('paste', e => { if (e.isTrusted && new TextEncoder().encode(e.clipboardData?.getData('text') ?? '').length > 256) {
    e.preventDefault();
    rejectOversized();
} });
void client.open({ kind: 'popup' }).then(r => {
    opened = r.outcome.ok;
    render();
    if (opened) {
        void refresh();
        void readCanvasVisibility();
    }
});
const timer = setInterval(() => {
    if (deadline && systemClock.now() >= deadline) {
        outgoing.value = '';
        deadline = 0;
    }
    void refresh();
    render();
}, 500);
window.addEventListener('pagehide', () => { clearInterval(timer); ++intent; clearFields(); client.close(); });
document.addEventListener('visibilitychange', () => {
    render();
    if (!document.hidden)
        void refresh();
});
render();
