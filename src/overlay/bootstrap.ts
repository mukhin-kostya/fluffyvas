import { RoomRuntimeClient } from '../protocol/runtime-client.js';
import { StatusDeadline } from '../protocol/clock.js';
import { RoomCanvasRenderer } from './render.js';
import { Palette } from './palette.js';
import { PendingLayer } from './pending.js';
import { CanvasInput } from './input.js';
import { MovementControls } from './movement.js';
import { CompactView } from './compact.js';
import { statusLabel, recoveryHint } from './status.js';
import { preferences, lease as validateLease, viewState } from '../../shared/runtime-schemas.js';
import type { RoomViewState } from '../../shared/runtime-schemas.js';
import { object, literal, capability } from '../../shared/primitives.js';
import { DomainError } from '../protocol/errors.js';
const status = document.getElementById('status')!, drawing = document.getElementById('drawing')!, delivery = document.getElementById('delivery')!;
const renderer = new RoomCanvasRenderer(drawing), proof = new StatusDeadline(), leaseProof = new StatusDeadline();
let client: RoomRuntimeClient | null = null, lease: ReturnType<typeof validateLease> | null = null, lastState: RoomViewState | null = null, polling = false, renewing = false, compactMode = false;
const pending = new PendingLayer(drawing, delivery);
const palette = new Palette(document.getElementById('palette')!, ready, async (color) => {
    if (!client || !ready())
        throw new DomainError('UNAUTHORIZED');
    const r = await client.request('preferences.commit', { target: 'color', color });
    if (!r.outcome.ok)
        throw new DomainError('UNAUTHORIZED');
    return preferences(r.outcome.result);
}, () => { delivery.textContent = 'Color could not be saved'; });
const input = new CanvasInput(drawing, pending, {
    canvas: () => renderer.element, ready, color: () => palette.color, refresh: () => { void read(); },
    async send(cells) {
        const canvas = lastState?.canvas;
        if (!client || !lease || !canvas || !ready())
            throw new DomainError('UNAUTHORIZED');
        const r = await client.request('draw.propose', { leaseId: lease.leaseId, roomId: canvas.roomId, roomEpoch: canvas.roomEpoch, cells });
        if (!r.outcome.ok)
            throw new DomainError(r.outcome.code === 'BUSY' || r.outcome.code === 'RATE_LIMITED' ? r.outcome.code : 'UNAUTHORIZED');
    },
});
const movement = new MovementControls(document.getElementById('movement')!, bound, async (position) => {
    if (!client || !bound())
        throw new DomainError('UNAUTHORIZED');
    const r = await client.request('preferences.commit', { target: 'position', position });
    if (!r.outcome.ok)
        throw new DomainError('UNAUTHORIZED');
    return preferences(r.outcome.result);
}, () => { delivery.textContent = 'Canvas position could not be saved'; });
const compact = new CompactView(bound, value => { compactMode = value; input.lock(); palette.refresh(); paint(); });
function bound() { return !!client && !!lease && !!lastState && lastState.lease?.leaseId === lease.leaseId && leaseProof.valid(); }
function ready() { return !compactMode && !!lastState && lastState.status.state === 'connected' && lastState.status.drawingEnabled && proof.valid() && leaseProof.valid() && !!lease; }
function lock() { drawing.hidden = true; input.lock(); palette.refresh(); renderer.clear(); }
function paint() {
    if (!ready() || !lastState?.canvas) {
        lock();
        return;
    }
    drawing.hidden = false;
    renderer.apply(lastState.canvas);
    pending.paint();
    pending.acceptedPending(lastState.canvas.revision > lastState.canvas.confirmedRevision);
    palette.refresh();
}
function apply(state: RoomViewState, issuedAt?: number) {
    lastState = state;
    if (issuedAt !== undefined)
        proof.acceptCorrelated(issuedAt, state.status.proofExpiresInMs);
    if (state.status.state !== 'connected' || state.status.proofExpiresInMs === 0)
        proof.invalidate();
    status.textContent = statusLabel(state.status, proof.valid());
    const hint = document.getElementById('recovery-note')!;
    hint.textContent = recoveryHint(state.status);
    hint.hidden = !hint.textContent;
    document.getElementById('retry')!.hidden = !state.status.retryRequired;
    movement.hydrate(state.preferences.position, issuedAt);
    palette.hydrate(state.preferences, issuedAt);
    input.observe(state, issuedAt);
    compact.refresh();
    paint();
}
async function read() {
    if (!client || !lease || polling)
        return;
    polling = true;
    try {
        const r = await client.request('view.read', {});
        if (r.outcome.ok)
            apply(viewState(r.outcome.result), r.issuedAt);
        else {
            proof.invalidate();
            lock();
        }
    }
    catch {
        proof.invalidate();
        lock();
    }
    finally {
        polling = false;
    }
}
async function renew() {
    if (!client || !lease || renewing)
        return;
    renewing = true;
    try {
        const r = await client.request('view.renew', { leaseId: lease.leaseId });
        if (!r.outcome.ok)
            throw new Error('UNAUTHORIZED');
        const next = validateLease(r.outcome.result);
        if (next.leaseId !== lease.leaseId)
            throw new Error('UNAUTHORIZED');
        lease = next;
        leaseProof.acceptCorrelated(r.issuedAt, next.expiresInMs);
    }
    catch {
        leaseProof.invalidate();
        lock();
    }
    finally {
        renewing = false;
    }
}
async function bootstrap(event: MessageEvent<unknown>) {
    if (client || event.source !== parent || !/^https?:\/\//.test(event.origin))
        return;
    let capabilityValue: string;
    try {
        capabilityValue = object({ v: literal(2), type: literal('view.bootstrap'), messageNo: literal(1), mountCapability: capability })(event.data).mountCapability;
    }
    catch {
        return;
    }
    window.removeEventListener('message', bootstrap);
    client = new RoomRuntimeClient(chrome.runtime.connect({ name: 'fluffyvas-v2' }), message => {
        if (message.type === 'view.state')
            apply(message.payload.state);
        else if (message.type === 'view.revoke') {
            proof.invalidate();
            leaseProof.invalidate();
            lastState = null;
            lock();
            client?.close();
        }
    }, () => { proof.invalidate(); leaseProof.invalidate(); lease = null; lastState = null; lock(); status.textContent = 'Reopen FluffyVas on this page'; });
    try {
        if (!(await client.open({ kind: 'overlay', mountCapability: capabilityValue })).outcome.ok)
            return;
        const r = await client.request('view.mount', { mountCapability: capabilityValue });
        if (!r.outcome.ok)
            throw new Error('UNAUTHORIZED');
        lease = validateLease(r.outcome.result);
        leaseProof.acceptCorrelated(r.issuedAt, lease.expiresInMs);
        await read();
    }
    catch {
        client?.close();
    }
}
window.addEventListener('message', bootstrap);
let lastRenew = 0;
const timer = setInterval(() => {
    if (!ready())
        lock();
    movement.refresh();
    compact.refresh();
    if (performance.now() - lastRenew >= 1000) {
        lastRenew = performance.now();
        void renew();
    }
    void read();
}, 250);
document.addEventListener('visibilitychange', () => {
    if (!ready())
        lock();
    if (!document.hidden) {
        void renew();
        void read();
    }
});
document.getElementById('retry')!.addEventListener('click', e => {
    if (e.isTrusted && client)
        void client.request('session.retry', {}).then(() => read());
});
document.getElementById('leave')!.addEventListener('click', e => {
    if (!e.isTrusted || !client)
        return;
    proof.invalidate();
    lock();
    void client.request('session.leave', {});
});
window.addEventListener('pagehide', () => { clearInterval(timer); client?.close(); lastState = null; lock(); });
