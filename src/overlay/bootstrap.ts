import { RuntimeClient } from '../protocol/runtime-client.js';
import { StatusDeadline } from '../protocol/clock.js';
import type { CanvasOutput, Lease, ViewState } from '../protocol/model.js';
import { validateBootstrap } from '../protocol/runtime-validation.js';
import { statusLabel, recoveryHint } from './status.js';
import { CanvasRenderer } from './render.js';
import { Palette } from './palette.js';
import { PendingLayer } from './pending.js';
import { MovementControls } from './movement.js';
import { CompactView } from './compact.js';
import { CanvasInput } from './input.js';
import { DomainError, errorCode } from '../protocol/errors.js';
import { errors } from '../popup/copy.js';
const status = document.getElementById('status')!, drawing = document.getElementById('drawing')!;
const renderer = new CanvasRenderer(drawing), proof = new StatusDeadline(), leaseProof = new StatusDeadline();
let client: RuntimeClient | null = null, lease: Lease | null = null, lastState: ViewState | null = null;
let canvas: CanvasOutput | null = null, polling = false, renewing = false, compactMode = false;
const pending = new PendingLayer(drawing, document.getElementById('delivery')!);
const palette = new Palette(document.getElementById('palette')!, ready, async color => {
  if (!client || !ready()) throw new DomainError('UNAUTHORIZED');
  const result = await client.request('preferences.commit', { target: 'color', color });
  if (!result.outcome.ok) throw new DomainError(result.outcome.code);
  if (!('color' in result.outcome.result)) throw new DomainError('INVALID_MESSAGE'); return result.outcome.result;
}, error => { document.getElementById('delivery')!.textContent = errors[errorCode(error, 'STORAGE_FAILED')]; });
const input = new CanvasInput(drawing, pending, {
  canvas: () => renderer.element, ready, color: () => palette.color, refresh: () => { void read(); },
  async send(cells) {
    if (!client || !lease || !canvas || !ready()) throw new DomainError('UNAUTHORIZED');
    const result = await client.request('draw.propose', { leaseId: lease.leaseId, sessionId: canvas.value.sessionId, generation: canvas.value.generation, cells });
    if (!result.outcome.ok) throw new DomainError(result.outcome.code);
  },
});
const movement = new MovementControls(document.getElementById('movement')!, bound, async position => {
  if (!client || !bound()) throw new DomainError('UNAUTHORIZED');
  const result = await client.request('preferences.commit', { target: 'position', position });
  if (!result.outcome.ok) throw new DomainError(result.outcome.code);
  if (!('position' in result.outcome.result)) throw new DomainError('INVALID_MESSAGE'); return result.outcome.result;
}, () => { document.getElementById('delivery')!.textContent = 'Canvas position could not be saved'; });
const compact = new CompactView(bound, value => { compactMode = value; input.lock(); palette.refresh(); paint(); });
function bound(): boolean { return !!client && !!lease && !!lastState && lastState.lease?.leaseId === lease.leaseId && leaseProof.valid(); }
function lock(): void { drawing.hidden = true; input.lock(); palette.refresh(); renderer.clear(); }
function ready(): boolean { return !compactMode && !!lastState && lastState.status.state === 'connected' && lastState.status.drawingEnabled && proof.valid() && leaseProof.valid() && !!lease; }
function paint(): void {
  if (!ready() || !canvas) { lock(); return; }
  drawing.hidden = false; if (!renderer.apply(canvas)) queueMicrotask(() => { void read(); }); pending.paint(); palette.refresh();
}
function apply(state: ViewState, issuedAt?: number): void {
  lastState = state;
  const hint = document.getElementById('recovery-note')!; hint.textContent = recoveryHint(state.status); hint.hidden = !hint.textContent;
  document.getElementById('retry')!.hidden = !state.status.retryRequiresAction;
  if (issuedAt !== undefined) proof.acceptCorrelated(issuedAt, state.status.proofExpiresInMs);
  if (state.status.state !== 'connected' || state.status.proofExpiresInMs === 0) proof.invalidate();
  status.textContent = statusLabel(state.status, proof.valid()); if (state.canvas) canvas = state.canvas; paint();
  movement.hydrate(state.preferences.position, issuedAt); compact.refresh();
  palette.hydrate(state.preferences, issuedAt); input.observe(state, issuedAt);
}
async function read(): Promise<void> {
  if (!client || !lease || polling) return; polling = true;
  try {
    const result = await client.request('view.read', {});
    if (result.outcome.ok && 'preferences' in result.outcome.result) apply(result.outcome.result as ViewState, result.issuedAt);
    else { proof.invalidate(); lock(); }
  } catch { proof.invalidate(); lock(); } finally { polling = false; }
}
async function renew(): Promise<void> {
  if (!client || !lease || renewing) return; renewing = true;
  try {
    const result = await client.request('view.renew', { leaseId: lease.leaseId });
    if (result.outcome.ok && 'leaseId' in result.outcome.result && result.outcome.result.leaseId === lease.leaseId) {
      lease = result.outcome.result; leaseProof.acceptCorrelated(result.issuedAt, lease.expiresInMs);
    } else { leaseProof.invalidate(); lock(); }
  } catch { leaseProof.invalidate(); lock(); } finally { renewing = false; }
}
async function bootstrap(event: MessageEvent<unknown>): Promise<void> {
  if (client || event.source !== parent || !/^https?:\/\//.test(event.origin)) return;
  let capability: string; try { capability = validateBootstrap(event.data); } catch { return; }
  window.removeEventListener('message', bootstrap);
  client = new RuntimeClient(chrome.runtime.connect({ name: 'fluffyvas-v1' }), message => {
    if (message.type === 'view.state') apply(message.payload.state);
    else if (message.type === 'view.revoke') { proof.invalidate(); leaseProof.invalidate(); canvas = null; lock(); client?.close(); }
  }, () => { proof.invalidate(); leaseProof.invalidate(); lease = null; canvas = null; lock(); status.textContent = 'Reopen FluffyVas on this page'; });
  try {
    if (!(await client.open({ kind: 'overlay', mountCapability: capability })).outcome.ok) return;
    const result = await client.request('view.mount', { mountCapability: capability });
    if (!result.outcome.ok || !('leaseId' in result.outcome.result)) { client.close(); return; }
    lease = result.outcome.result; leaseProof.acceptCorrelated(result.issuedAt, lease.expiresInMs); await read();
  } catch { client?.close(); }
}
window.addEventListener('message', bootstrap);
let lastRenew = 0;
const ticker = setInterval(() => {
  if (!ready()) lock(); movement.refresh(); compact.refresh(); if (performance.now() - lastRenew >= 1000) { lastRenew = performance.now(); void renew(); } void read();
}, 250);
document.addEventListener('visibilitychange', () => { if (!ready()) lock(); if (!document.hidden) { void renew(); void read(); } });
document.getElementById('retry')!.addEventListener('click', event => { if (event.isTrusted && client) void client.request('session.retry', {}).then(() => read()); });
document.getElementById('leave')!.addEventListener('click', event => {
  if (!event.isTrusted || !client) return; proof.invalidate(); lock(); void client.request('session.leave', {});
});
window.addEventListener('pagehide', () => { clearInterval(ticker); client?.close(); canvas = null; lock(); });
