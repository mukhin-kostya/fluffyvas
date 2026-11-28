import { RuntimeClient } from '../protocol/runtime-client.js';
import { StatusDeadline } from '../protocol/clock.js';
import type { CanvasOutput, Lease, ViewState } from '../protocol/model.js';
import { validateBootstrap } from '../protocol/runtime-validation.js';
import { statusLabel } from './status.js';
import { CanvasRenderer } from './render.js';
const status = document.getElementById('status')!, drawing = document.getElementById('drawing')!;
const renderer = new CanvasRenderer(drawing), proof = new StatusDeadline(), leaseProof = new StatusDeadline();
let client: RuntimeClient | null = null, lease: Lease | null = null, lastState: ViewState | null = null;
let canvas: CanvasOutput | null = null, polling = false, renewing = false;
function lock(): void { drawing.hidden = true; renderer.clear(); }
function ready(): boolean { return !!lastState && lastState.status.state === 'connected' && lastState.status.drawingEnabled && proof.valid() && leaseProof.valid() && !!lease; }
function paint(): void { if (!ready() || !canvas) { lock(); return; } drawing.hidden = false; renderer.apply(canvas); }
function apply(state: ViewState, issuedAt?: number): void {
  lastState = state;
  if (issuedAt !== undefined) proof.acceptCorrelated(issuedAt, state.status.proofExpiresInMs);
  if (state.status.state !== 'connected' || state.status.proofExpiresInMs === 0) proof.invalidate();
  status.textContent = statusLabel(state.status, proof.valid()); if (state.canvas) canvas = state.canvas; paint();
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
const ticker = setInterval(() => { if (!ready()) lock(); void renew(); void read(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!ready()) lock(); if (!document.hidden) { void renew(); void read(); } });
document.getElementById('leave')!.addEventListener('click', event => {
  if (!event.isTrusted || !client) return; proof.invalidate(); lock(); void client.request('session.leave', {});
});
window.addEventListener('pagehide', () => { clearInterval(ticker); client?.close(); canvas = null; lock(); });
