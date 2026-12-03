import { RoomRuntimeRouter } from './runtime-router.js';
import type { LocalContext } from './runtime-router.js';
import { PreferenceStore } from './preferences.js';
import { SiteAccess } from './site-access.js';
import { CanvasVisibility } from './canvas-visibility.js';
import { ViewLeases } from './view-leases.js';
import { RoomCoordinator } from './room-coordinator.js';
import { roomViewState } from './view-state.js';
import { commitPreferences } from './preference-commands.js';
import type { RoomRequest, RoomViewState } from '../../shared/runtime-schemas.js';
import { requireValue, ServiceFault } from '../../shared/primitives.js';
let leases: ViewLeases;
const preferences = new PreferenceStore(), visibility = new CanvasVisibility();
const site = new SiteAccess(reason => leases?.revoke(reason), () => visibility.enabled && room.hasCanvasSession());
let invitationWasAvailable = false, previousRoomEpoch: string | null = null, hadCanvasSession = false;
const room = new RoomCoordinator(__FV_SERVICE_ENDPOINT__, () => {
    const available = room.invitation().invitation !== null;
    if (invitationWasAvailable && !available)
        router.clear('invitation');
    invitationWasAvailable = available;
    const canvas = room.canvas(), epoch = canvas ? `${canvas.roomId}.${canvas.roomEpoch}` : null;
    if (previousRoomEpoch !== null && epoch !== previousRoomEpoch)
        router.clear('session');
    previousRoomEpoch = epoch;
    const hasCanvasSession = room.hasCanvasSession();
    if (hasCanvasSession !== hadCanvasSession) {
        hadCanvasSession = hasCanvasSession;
        if (hasCanvasSession) scheduleActive();
        else site.invalidate('inactive-view');
    }
    scheduleBroadcast();
});
const router = new RoomRuntimeRouter(chrome.runtime.id, {
    authorize(context, opening) {
        if (context.kind === 'popup')
            return true;
        if (context.kind === 'shell')
            return site.current(context);
        return opening.payload.kind === 'overlay' && leases.reserve(context, opening.payload.mountCapability);
    },
    current(context) { return context.active && (context.kind === 'popup' || (context.kind === 'shell' ? site.current(context) : leases.bound(context))); },
    handle,
    closed(context) {
        leases?.disconnected(context);
        if (context.kind === 'shell' || context.kind === 'overlay') {
            site.retired();
            scheduleActive();
        }
    },
});
leases = new ViewLeases(context => site.current(context), (context, type, payload) => router.event(context, type, payload), context => router.close(context));
const initialized = Promise.all([leases.initialize(), chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }), room.initialized]).then(async () => {
    // Unreadable display settings fail hidden without blocking room recovery or Leave.
    await visibility.initialize().catch(() => {});
    await site.inject();
});
chrome.runtime.onConnect.addListener(port => router.attach(port));
async function view(context: LocalContext): Promise<RoomViewState> {
    const prefs = await preferences.read('popup', () => context.active);
    requireValue('color' in prefs);
    return roomViewState(context, room.status(), room.canvas(), prefs, context.kind === 'overlay' ? leases.lease(context) : null, site.status);
}
async function handle(context: LocalContext, message: RoomRequest): Promise<unknown> {
    await initialized;
    switch (message.type) {
        case 'view.register': {
            await site.refresh();
            const value = await preferences.read('shell', () => site.current(context));
            return leases.register(context, value.position);
        }
        case 'view.mount':
            await site.refresh();
            return leases.consume(context, message.payload.mountCapability);
        case 'view.renew':
            await site.refresh();
            return leases.renew(context, message.payload.leaseId);
        case 'view.detach':
            requireValue(leases.valid(context, message.payload.leaseId));
            leases.revoke('inactive-view');
            return { accepted: true };
        case 'preferences.read': return preferences.read(context.kind, () => context.kind === 'popup' || leases.valid(context) || leases.shell(context));
        case 'preferences.commit':
            await site.refresh();
            return commitPreferences(context, message.payload, preferences, () => context.kind === 'popup' || leases.valid(context) || leases.shell(context), () => room.status().state === 'connected', position => {
                for (const target of router.contexts)
                    if (leases.shell(target))
                        router.event(target, 'view.place', { position });
            });
        case 'site.requestAccess': {
            const result = await site.request();
            await site.inject(true);
            return result;
        }
        case 'canvas.visibility.read': return { enabled: await visibility.read() };
        case 'canvas.visibility.set': {
            const enabled = await visibility.set(message.payload.enabled, () => context.active);
            site.invalidate('inactive-view');
            if (enabled) await site.inject(true);
            scheduleBroadcast();
            return { enabled };
        }
        case 'view.read':
            await site.refresh();
            if (context.kind === 'overlay')
                requireValue(leases.valid(context));
            if (context.kind === 'popup' && site.status === 'granted' && !shellMounted())
                await site.inject(true);
            return view(context);
        case 'room.create': return room.create();
        case 'room.join': return room.join(message.payload.invitation);
        case 'room.readInvitation': return room.invitation();
        case 'room.rejectOversized':
            await room.rejectInvalid();
            throw new ServiceFault('INVALID_INPUT');
        case 'room.cancel':
        case 'session.leave':
            router.clear('invitation');
            router.clear('session');
            return room.leave();
        case 'session.retry': return room.retry();
        case 'draw.propose':
            await site.refresh();
            return room.draw(message.payload.cells.map(c => [c.index, c.color]), () => leases.valid(context, message.payload.leaseId) && room.canvas()?.roomId === message.payload.roomId && room.canvas()?.roomEpoch === message.payload.roomEpoch);
        default: throw new ServiceFault('PROTOCOL_VIOLATION');
    }
}
let broadcasting = false, dirty = false;
function scheduleBroadcast(): void {
    dirty = true;
    if (broadcasting)
        return;
    broadcasting = true;
    setTimeout(() => { void broadcast(); }, 16);
}
async function broadcast(): Promise<void> {
    dirty = false;
    try {
        for (const context of router.contexts)
            if (context.kind === 'popup' || (context.kind === 'overlay' && leases.valid(context))) {
                const state = await view(context);
                if (context.active)
                    router.event(context, 'view.state', { state });
            }
    }
    catch { /* Current views fail closed on their own lease and proof deadlines. */ }
    finally {
        broadcasting = false;
        if (dirty)
            scheduleBroadcast();
    }
}
let activeScheduled = false;
function shellMounted(): boolean { return router.contexts.some(context => context.kind === 'shell' && leases.shell(context)); }
function scheduleActive(attempt = 0): void {
    if (activeScheduled)
        return;
    activeScheduled = true;
    setTimeout(() => {
        activeScheduled = false;
        void initialized.then(() => site.inject(attempt > 0 && !shellMounted())).then(() => {
            scheduleBroadcast();
            // Native disconnect delivery can trail an earlier injection. Retry the
            // authorized document after its obsolete shell has finished disposal.
            if (!shellMounted() && attempt < 4 && !['unsupported', 'not-granted'].includes(site.status))
                setTimeout(() => scheduleActive(attempt + 1), 100);
        }).catch(() => { });
    }, 0);
}
function retire(reason: 'inactive-view' | 'document-changed' | 'permission-removed'): void {
    site.invalidate(reason);
    scheduleActive();
}
chrome.tabs.onActivated.addListener(() => retire('inactive-view'));
chrome.windows.onFocusChanged.addListener(() => retire('inactive-view'));
chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (tabId === site.tabId && (change.status === 'loading' || change.url !== undefined))
        retire('document-changed');
    else if (change.status === 'complete')
        scheduleActive();
});
chrome.tabs.onRemoved.addListener(tabId => {
    if (tabId === site.tabId)
        retire('inactive-view');
});
chrome.tabs.onAttached.addListener(() => retire('inactive-view'));
chrome.tabs.onDetached.addListener(() => retire('inactive-view'));
chrome.permissions.onAdded.addListener(() => { retire('inactive-view'); });
chrome.permissions.onRemoved.addListener(() => { retire('permission-removed'); });
chrome.runtime.onInstalled.addListener(() => { void initialized; });
