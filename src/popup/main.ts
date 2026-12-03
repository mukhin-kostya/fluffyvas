import './styles.css';
import { RoomRuntimeClient } from '../protocol/runtime-client.js';
import type { RoomRequest, RoomPayload, RoomViewState, LocalError } from '../../shared/runtime-schemas.js';
import { roomLabels, roomErrors } from './copy.js';
import { StatusDeadline, systemClock } from '../protocol/clock.js';
import { activeSiteTarget, requestSiteAccess } from './site-access.js';
import type { SiteTarget } from './site-access.js';
import { object, bool } from '../../shared/primitives.js';
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const incoming = el<HTMLInputElement>('incoming'), outgoing = el<HTMLInputElement>('outgoing');
const proof = new StatusDeadline();
let state: RoomViewState | null = null, opened = false, busy = false, polling = false, intent = 0, restoring = false, deadline = 0, actionError: LocalError | null = null;
let inputError = false;
let siteTarget: SiteTarget | null = null, siteBusy = false, siteTargetEpoch = 0;
let canvasEnabled: boolean | null = null, canvasWriting = false, canvasError = false, canvasRead = 0;
let canvasPending: boolean | null = null;
let copyTimer: ReturnType<typeof setTimeout> | null = null;
const visibilityResult = object({ enabled: bool });
const client = new RoomRuntimeClient(chrome.runtime.connect({ name: 'fluffyvas-v2' }), message => {
    if (message.type === 'view.state')
        apply(message.payload.state);
}, () => { opened = false; clearFields(); actionError = 'CHANNEL_CLOSED'; inputError = false; render(); });
function clearCopyFeedback() {
    if (copyTimer !== null) clearTimeout(copyTimer);
    copyTimer = null;
    el('copy-tooltip').hidden = true;
    el('copy').removeAttribute('aria-describedby');
    el('code-help').textContent = '';
    el('code-help').hidden = true;
}
function clearFields() { outgoing.value = ''; incoming.value = ''; deadline = 0; clearCopyFeedback(); }
function render() {
    el<HTMLInputElement>('canvas-enabled').checked = canvasPending ?? (canvasEnabled === true);
    el<HTMLInputElement>('canvas-enabled').disabled = !opened || canvasWriting || canvasEnabled === null;
    el('canvas-help').textContent = canvasError ? 'Canvas visibility could not be saved or read. Reopen FluffyVas and try again.' : '';
    el('canvas-help').hidden = !canvasError;
    const s = state?.status, phase = s?.state ?? 'not-connected', retained = s?.deletion === 'failed' || phase !== 'not-connected' && (phase !== 'error' || s?.retryRequired);
    el('status').textContent = phase === 'connected' && !proof.valid() ? 'Checking the connection…' : roomLabels[phase];
    el('dot').classList.toggle('connected', phase === 'connected' && proof.valid());
    const error = actionError ?? s?.error;
    el('error').hidden = !error;
    el('error').textContent = error ? roomErrors[error] : '';
    el<HTMLButtonElement>('create').disabled = !opened || busy || retained || (s?.generationWaitMs ?? 0) > 0;
    el<HTMLButtonElement>('accept').disabled = !opened || busy || retained || !incoming.value || (s?.invalidJoinWaitMs ?? 0) > 0;
    const wait = Math.max(s?.generationWaitMs ?? 0, s?.invalidJoinWaitMs ?? 0);
    el('admission').hidden = wait <= 0;
    el('admission').textContent = wait > 0 ? `Try again in ${Math.ceil(wait / 1000)}s.` : '';
    el('sharing').hidden = phase === 'connected';
    el('cancel').hidden = !['creating', 'waiting', 'joining', 'synchronizing'].includes(phase);
    el('leave').hidden = phase === 'not-connected';
    el('retry').hidden = !s?.retryRequired;
    const showCode = phase === 'creating' || phase === 'waiting' || Boolean(outgoing.value && systemClock.now() < deadline);
    el('code-section').hidden = !showCode;
    el('join-form').hidden = showCode;
    const cancel = el('cancel'), actions = el(el('code-section').hidden ? 'session-actions' : 'invitation-actions');
    if (cancel.parentElement !== actions) actions.insertBefore(cancel, actions.querySelector('#countdown'));
    el<HTMLButtonElement>('copy').disabled = !outgoing.value || systemClock.now() >= deadline;
    if (el<HTMLButtonElement>('copy').disabled) clearCopyFeedback();
    el('countdown').textContent = outgoing.value ? `${Math.max(0, Math.ceil((deadline - systemClock.now()) / 1000))}s remaining` : '';
    el<HTMLButtonElement>('site').textContent = s?.siteAccess === 'granted' ? 'Show canvas' : 'Allow on this site';
    el<HTMLButtonElement>('site').disabled = !opened || busy || siteBusy || canvasWriting || !siteTarget || canvasEnabled !== true;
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
    clearCopyFeedback();
    if (value.invitation && value.expiresInMs > 0) {
        outgoing.value = value.invitation;
        deadline = issuedAt + value.expiresInMs;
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
    const invitation = outgoing.value, copyIntent = intent;
    const current = () => opened && intent === copyIntent && outgoing.value === invitation && systemClock.now() < deadline;
    clearCopyFeedback();
    void navigator.clipboard.writeText(invitation).then(() => {
        if (!current()) return;
        el('copy-tooltip').hidden = false;
        el('copy').setAttribute('aria-describedby', 'copy-tooltip');
        copyTimer = setTimeout(clearCopyFeedback, 1000);
    }, () => {
        if (!current()) return;
        outgoing.focus(); outgoing.select();
        el('code-help').textContent = 'Copy the selected invitation using your keyboard.';
        el('code-help').hidden = false;
    });
});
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
incoming.addEventListener('input', () => {
    const upper = incoming.value.replace(/[a-z]/g, letter => letter.toUpperCase());
    if (upper !== incoming.value) {
        const { selectionStart, selectionEnd, selectionDirection } = incoming;
        incoming.value = upper;
        incoming.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined);
    }
    if (new TextEncoder().encode(incoming.value).length > 256) rejectOversized();
    else render();
});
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
