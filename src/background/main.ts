import { RuntimeRouter, type LocalContext } from './runtime-router.js';
import { PreferenceStore } from './preferences.js';
import { SiteAccess } from './site-access.js';
import { ViewLeases } from './view-leases.js';
import { CoordinatorLink } from './coordinator-link.js';
import { DomainError } from '../protocol/errors.js';
import type { CoordinatorCommand, ResultValue, RuntimeMessage, ViewState } from '../protocol/model.js';
import { requireValid } from '../protocol/validation.js';
const preferences = new PreferenceStore(), site = new SiteAccess();
let link: CoordinatorLink;
let leases: ViewLeases;
let pendingCode = false;
const router = new RuntimeRouter(chrome.runtime.id, {
  authorize(context, opening) {
    if (context.kind === 'popup' || context.kind === 'offscreen') return true;
    if (context.kind === 'shell') return site.current(context);
    return opening.payload.kind === 'overlay' && leases.reserve(context, opening.payload.mountCapability);
  },
  current(context) { return context.active && (context.kind === 'popup' || context.kind === 'offscreen' ||
    (context.kind === 'shell' ? site.current(context) : leases.bound(context))); },
  handle, state(_context, payload) {
    const status = payload.state.status;
    if (pendingCode && status.codeRemainingMs === 0) { router.clear('code'); pendingCode = false; }
    if (status.codeRemainingMs > 0) pendingCode = true;
    link.event(payload.state); scheduleBroadcast();
  },
  closed(context) { leases?.disconnected(context); if (context.kind === 'offscreen') link.disconnected(); },
});
link = new CoordinatorLink(router);
leases = new ViewLeases(context => site.current(context), (context, type, payload) => router.event(context, type, payload), context => router.close(context));
const initialized = leases.initialize().then(() => site.refresh());
chrome.runtime.onConnect.addListener(port => router.attach(port));

async function view(context: LocalContext): Promise<ViewState> {
  const state = link.state; if (!state) throw new DomainError('CHANNEL_CLOSED');
  const prefs = await preferences.read('popup', () => context.active);
  requireValid('color' in prefs);
  const lease = context.kind === 'overlay' ? leases.lease(context) : null;
  const proofExpiresInMs = link.proof.remainingMs();
  const enabled = !!lease && state.status.state === 'connected' && proofExpiresInMs > 0 && site.status === 'granted';
  return { canvas: context.kind === 'overlay' ? state.canvas : null,
    status: { ...state.status, siteAccess: site.status, proofExpiresInMs, drawingEnabled: enabled, paletteEnabled: enabled }, preferences: prefs, lease };
}
async function handle(context: LocalContext, message: RuntimeMessage): Promise<ResultValue> {
  await initialized;
  if (context.kind === 'offscreen') throw new DomainError('UNAUTHORIZED');
  switch (message.type) {
    case 'view.register': {
      await site.refresh(); const value = await preferences.read('shell', () => site.current(context));
      return leases.register(context, value.position);
    }
    case 'view.mount': await site.refresh(); return leases.consume(context, message.payload.mountCapability);
    case 'view.renew': await site.refresh(); return leases.renew(context, message.payload.leaseId);
    case 'view.detach': requireValid(leases.valid(context, message.payload.leaseId)); leases.revoke('inactive-view'); return { accepted: true };
    case 'preferences.read': return preferences.read(context.kind, () => context.kind === 'popup' || leases.valid(context) || leases.shell(context));
    case 'preferences.commit': {
      const color = message.payload.target !== 'position';
      if (color && (!link.proof.valid() || link.state?.status.state !== 'connected')) throw new DomainError('UNAUTHORIZED');
      const result = await preferences.commit(context.kind, message.payload, () => context.active && (context.kind === 'popup' || leases.valid(context) || leases.shell(context)));
      if (message.payload.target !== 'color') for (const target of router.contexts) if (leases.shell(target)) router.event(target, 'view.place', { position: result.position });
      return result;
    }
    case 'site.requestAccess': { const result = await site.request(); await site.inject(); return result; }
    case 'view.read': {
      await site.refresh(); if (context.kind === 'overlay') requireValid(leases.valid(context));
      const outcome = await link.command(context, message, { type: 'view.read', payload: {} });
      if (!outcome.ok) throw new DomainError(outcome.code); return view(context);
    }
    case 'draw.propose': await site.refresh(); requireValid(leases.valid(context, message.payload.leaseId)); return forward(context, message, { type: message.type, payload: message.payload });
    case 'pair.create': case 'pair.acceptOffer': case 'pair.acceptReply': case 'pair.cancel': case 'pair.resumeOffer': case 'pair.resumeReply': case 'pair.rejectOversized':
    case 'session.retry': case 'session.leave': return forward(context, message, { type: message.type, payload: message.payload } as CoordinatorCommand);
    default: throw new DomainError('UNAUTHORIZED');
  }
}
async function forward(context: LocalContext, message: RuntimeMessage, command: CoordinatorCommand): Promise<ResultValue> {
  const outcome = await link.command(context, message, command);
  if (!outcome.ok) throw new DomainError(outcome.code);
  if (command.type === 'session.leave' || command.type === 'pair.cancel') { router.clear('code'); router.clear('session'); }
  return outcome.result;
}
let broadcasting = false, dirty = false;
function scheduleBroadcast(): void {
  dirty = true; if (broadcasting) return; broadcasting = true;
  setTimeout(() => { void broadcast(); }, 16);
}
async function broadcast(): Promise<void> {
  dirty = false;
  try {
    for (const context of router.contexts) if (context.kind === 'popup' || (context.kind === 'overlay' && leases.valid(context))) {
      const state = await view(context); if (context.active) router.event(context, 'view.state', { state });
    }
  } catch { /* Current views fail closed on their own lease and proof deadlines. */ }
  finally { broadcasting = false; if (dirty) scheduleBroadcast(); }
}
chrome.permissions.onAdded.addListener(() => { void site.inject().then(scheduleBroadcast); });
chrome.permissions.onRemoved.addListener(() => { leases.revoke('permission-removed'); void site.refresh().then(scheduleBroadcast); });
chrome.runtime.onInstalled.addListener(() => { void initialized; });
