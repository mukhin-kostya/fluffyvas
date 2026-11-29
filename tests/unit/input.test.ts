import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CanvasInput } from '../../src/overlay/input.js';
import { PendingLayer } from '../../src/overlay/pending.js';
import type { RuntimeCell } from '../../src/protocol/model.js';
import { ID } from '../fixtures/protocol.js';
import { systemClock } from '../../src/protocol/clock.js';

function inputFixture(send: (cells: RuntimeCell[]) => Promise<void> = async () => {}) {
  const listeners = new Map<string, (event: PointerEvent) => void>(); let blur = () => {};
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { addEventListener(_type: string, callback: () => void) { blur = callback; } } });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement() {
    return { isConnected: false, setAttribute() {}, getContext: () => ({ clearRect() {}, fillRect() {} }), remove() { this.isConnected = false; } };
  } } });
  const parent = { addEventListener(type: string, callback: (event: PointerEvent) => void) { listeners.set(type, callback); },
    append(node: { isConnected: boolean }) { node.isConnected = true; } } as unknown as HTMLElement;
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 256, height: 256 }), setPointerCapture() {}, releasePointerCapture() {} } as unknown as HTMLCanvasElement;
  const label = { textContent: '' } as HTMLElement, pending = new PendingLayer(parent, label);
  const sent: RuntimeCell[][] = [];
  const input = new CanvasInput(parent, pending, { canvas: () => canvas, ready: () => true, color: () => 2,
    async send(cells) { sent.push(structuredClone(cells)); await send(cells); }, refresh() {} });
  const event = (type: string, x: number, y = 2) => listeners.get(type)!({ isTrusted: true, isPrimary: true, button: 0, pointerId: 1,
    target: canvas, clientX: x, clientY: y, preventDefault() {} } as unknown as PointerEvent);
  const observe = (revision: number, pendingCells = 0, roomEpoch = 0) => input.observe({ canvas: { roomId: ID, roomEpoch, revision, pixels: '0'.repeat(4096), confirmedRevision: revision, confirmedPixels: '0'.repeat(4096) }, status: { pendingCells } } as unknown as import('../../shared/runtime-schemas.js').RoomViewState, systemClock.now());
  observe(0);
  return { input, pending, label, sent, event, blur: () => blur(), observe };
}
const flush = () => new Promise(resolve => setTimeout(resolve, 30));
test('canceling unsent input clears its preview and a peer-only revision cannot confirm it', async () => {
  const f = inputFixture();
  try {
    f.event('pointerdown', 2); f.blur(); await flush();
    assert.equal(f.sent.length, 0); assert.equal(f.pending.size, 0); assert.match(f.label.textContent!, /cleared/);
    f.observe(1); assert.doesNotMatch(f.label.textContent!, /confirmed/i);
    f.event('pointerdown', 6); f.event('pointerup', 6); await flush(); f.observe(2);
    assert.equal(f.sent.length, 1); assert.equal(f.pending.size, 0); assert.equal(f.label.textContent, 'All changes confirmed');
  } finally { f.input.lock(); }
});
test('pointer cancellation removes only unsent preview while an admitted batch remains pending', async () => {
  let admit!: () => void; const admission = new Promise<void>(resolve => { admit = resolve; });
  const f = inputFixture(() => admission);
  try {
    f.event('pointerdown', 2); await flush(); f.event('pointermove', 6); f.event('pointercancel', 6);
    assert.equal(f.pending.size, 1); assert.match(f.label.textContent!, /Pending/); assert.match(f.label.textContent!, /cleared/);
    admit(); await flush(); f.observe(1, 1); assert.equal(f.pending.size, 1);
    f.observe(1, 0); assert.equal(f.pending.size, 0); assert.match(f.label.textContent!, /submitted changes confirmed/); assert.match(f.label.textContent!, /unsent input was cleared/);
  } finally { admit(); f.input.lock(); }
});
test('a fast exit paints its complete in-bounds segment and re-entry does not restart capture', async () => {
  for (const [x, y, count, edgeCell] of [[300,130,32,2111],[-20,130,33,2048],[130,-20,33,32],[130,300,32,4064],[-20,-20,33,0],[300,300,32,4095]]) {
    const f = inputFixture();
    try {
      f.event('pointerdown', 130, 130); f.event('pointermove', x!, y!); f.event('pointermove', 2, 2); f.event('pointerup', 2, 2); await flush();
      const cells = f.sent.flat(); assert.equal(cells.length, count); assert.ok(cells.some(cell => cell.index === edgeCell));
      assert.ok(cells.every(cell => cell.index >= 0 && cell.index < 4096)); assert.equal(f.sent.length, 1);
    } finally { f.input.lock(); }
  }
});

test('a recovered room epoch cannot confirm an earlier submitted preview from a later peer revision',async()=>{const f=inputFixture();try{f.event('pointerdown',2);f.event('pointerup',2);await flush();assert.equal(f.sent.length,1);f.observe(1,0,2);assert.doesNotMatch(f.label.textContent!,/All changes confirmed/);assert.match(f.label.textContent!,/reconciled/);}finally{f.input.lock();}});
