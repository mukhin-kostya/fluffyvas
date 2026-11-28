import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PeerMessageWindow, RuntimeMessageWindow, BoundedSerialQueue } from '../../src/protocol/message-window.js';
import { ID, HASH } from '../fixtures/protocol.js';
import type { RuntimeMessage } from '../../src/protocol/model.js';
import { RuntimeRouter } from '../../src/background/runtime-router.js';
import { RuntimeClient } from '../../src/protocol/runtime-client.js';
import { PreferenceStore } from '../../src/background/preferences.js';
import { TestPort, settle } from '../fixtures/runtime-ports.js';
import type { Preferences } from '../../src/protocol/model.js';
import { runtimeFrameDigest } from '../../src/protocol/runtime-digest.js';
import { validatePastedCodeSize } from '../../src/protocol/runtime-validation.js';
test('paste preflight accounts for escaping and the largest forwarded envelope without rejecting bounded invalid syntax', () => {
  for (const text of ['invalid', 'x'.repeat(96*1024), '"'.repeat(49*1024)]) assert.doesNotThrow(() => validatePastedCodeSize(text));
  for (const text of ['x'.repeat(96*1024+1), '"'.repeat(50*1024), '\\'.repeat(60*1024), '\u0001'.repeat(20*1024)])
    assert.throws(() => validatePastedCodeSize(text));
});
const response = (no: number): RuntimeMessage => ({ v: 1, type: 'runtime.result', channelId: ID, messageNo: no, replyTo: no,
  payload: { requestType: 'session.leave', outcome: { ok: true, result: { accepted: true } } } });
test('rejected local envelopes consume no wire numbers and the next request stays contiguous', async () => {
  const port = new TestPort(), client = new RuntimeClient(port, () => {}, () => {});
  try {
    const opening = client.open({ kind: 'popup' });
    port.receive({ v: 1, type: 'runtime.result', channelId: ID, messageNo: 1, replyTo: 1,
      payload: { requestType: 'runtime.open', outcome: { ok: true, result: { channelId: ID } } } }); await opening;
    for (const code of ['"'.repeat(60*1024), '\\'.repeat(60*1024), '\u0001'.repeat(20*1024)])
      assert.throws(() => client.request('pair.acceptReply', { code }));
    const next = client.request('view.read', {});
    assert.deepEqual((port.messages as RuntimeMessage[]).map(message => message.messageNo), [1, 2]);
    client.close(); assert.equal((await next).outcome.ok, false);
  } finally { client.close(); }
});
test('the local HTTP compatibility digest matches native SHA-256 across padding and size boundaries', async () => {
  for (const length of [0, 1, 55, 56, 63, 64, 65, 1024, 100 * 1024]) {
    const input = 'a'.repeat(length); assert.equal(await runtimeFrameDigest(input, null), await runtimeFrameDigest(input));
  }
  await assert.rejects(runtimeFrameDigest('a'.repeat(100 * 1024 + 1), null));
});
test('peer numbers admit once, compare retained digests and discard old history', () => {
  const window = new PeerMessageWindow();
  assert.equal(window.reserve(1, HASH), 'new'); assert.equal(window.reserve(1, HASH), 'duplicate');
  assert.throws(() => window.reserve(1, '1'.repeat(64))); assert.throws(() => window.reserve(2, HASH)); window.commit(1);
  assert.equal(window.reserve(1, HASH), 'duplicate'); assert.throws(() => window.reserve(3, HASH));
  for (let no = 2; no <= 65; no++) { window.reserve(no, HASH); window.commit(no); }
  assert.equal(window.retainedCount, 64); assert.equal(window.reserve(1, '1'.repeat(64)), 'old');
});
test('runtime requests join pending effects and cache only bounded responses', () => {
  const window = new RuntimeMessageWindow();
  window.admit(1, HASH, 'code'); assert.equal(window.admit(1, HASH, 'code'), 'duplicate'); assert.equal(window.isPending(1), true);
  window.complete(1, response(1)); assert.equal(window.result(1)?.replyTo, 1);
  window.clearScope('code'); assert.equal(window.result(1), undefined); assert.equal(window.admit(1, HASH, 'code'), 'old');
  for (let no = 2; no <= 150; no++) { window.admit(no, HASH, 'control'); window.complete(no, response(no)); }
  assert.equal(window.retainedCount, 128); assert.equal(window.result(134), undefined); assert.ok(window.result(135));
  assert.ok(window.cachedBytes <= 256 * 1024); window.close(); assert.equal(window.cachedBytes, 0);
});
test('Leave has a reserved inflight slot and cleared work cannot recreate a sensitive result', () => {
  const window = new RuntimeMessageWindow();
  for (let no = 1; no <= 15; no++) window.admit(no, HASH, 'code');
  assert.throws(() => window.admit(16, HASH, 'code'));
  assert.equal(window.admit(16, HASH, 'session', true), 'new'); window.clearScope('code');
  const cleared = window.complete(1, { ...response(1), type: 'runtime.result', payload: { requestType: 'pair.create',
    outcome: { ok: true, result: { kind: 'offer', code: 'FV1:AA', expiresInMs: 1000 } } } }); assert.equal(window.result(1), undefined);
  assert.equal(cleared.type, 'runtime.result');
  if (cleared.type === 'runtime.result') assert.deepEqual(cleared.payload.outcome, { ok: false, code: 'STALE_ATTEMPT' });
});
test('cached code results also respect the total byte budget', () => {
  const window = new RuntimeMessageWindow();
  for (let no = 1; no <= 3; no++) {
    window.admit(no, HASH, 'code');
    window.complete(no, { v: 1, type: 'runtime.result', channelId: ID, messageNo: no, replyTo: no,
      payload: { requestType: 'pair.create', outcome: { ok: true, result: { kind: 'offer', code: 'FV1:' + 'A'.repeat(95 * 1024), expiresInMs: 1000 } } } });
  }
  assert.equal(window.result(1), undefined); assert.ok(window.result(2)); assert.ok(window.cachedBytes <= 256 * 1024);
});
test('bounded serial queue includes active work and closes without processing overflow', async () => {
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const processed: number[] = []; const errors: unknown[] = [];
  const queue = new BoundedSerialQueue<number>(async n => { processed.push(n); await gate; }, e => errors.push(e), 2, 4);
  assert.equal(queue.push(1, 2), true); assert.equal(queue.push(2, 2), true); assert.equal(queue.push(3, 0), false);
  release(); await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(processed, [1]); assert.equal(errors.length, 1); assert.equal(queue.push(4, 0), false);
});
test('actual native sender and one retained opening prevent duplicate allocation or forged roles', async () => {
  const extensionId = 'a'.repeat(32); let reservations = 0, effects = 0;
  const router = new RuntimeRouter(extensionId, {
    authorize: context => { reservations++; return context.kind === 'popup'; }, current: context => context.active,
    handle: async () => { effects++; return { accepted: true }; }, state() {}, closed() {},
  });
  const port = new TestPort({ id: extensionId, url: `chrome-extension://${extensionId}/popup/index.html` }); router.attach(port);
  const opening = { v: 1, type: 'runtime.open', channelId: null, messageNo: 1, replyTo: null, payload: { kind: 'popup' } };
  port.receive(opening); await settle(); port.receive(opening); await settle();
  assert.equal(router.contexts.length, 1); assert.equal(reservations, 1); assert.deepEqual(port.messages[0], port.messages[1]);
  const channelId = router.contexts[0]!.channelId;
  const leave = { v: 1, type: 'session.leave', channelId, messageNo: 2, replyTo: null, payload: {} };
  port.receive(leave); port.receive(leave); await settle(); assert.equal(effects, 1);
  port.receive({ ...opening, payload: { kind: 'offscreen' } }); await settle(); assert.equal(port.disconnected, true);
  const page = new TestPort({ id: extensionId, url: 'https://example.test/', frameId: 0, documentId: 'doc', tab: { id: 1 } as chrome.tabs.Tab });
  router.attach(page); page.receive(opening); await settle(); assert.equal(page.disconnected, true); assert.equal(reservations, 1);
});
test('unbound frames cannot reserve any authorized slots, valid slots stop at eight', async () => {
  const extensionId = 'a'.repeat(32);
  const router = new RuntimeRouter(extensionId, { authorize: c => c.kind === 'popup', current: c => c.active,
    handle: async () => ({ accepted: true }), state() {}, closed() {} });
  const ports: TestPort[] = [];
  for (let n = 0; n < 12; n++) {
    const port = new TestPort({ id: extensionId, url: `chrome-extension://${extensionId}/overlay/index.html`, documentId: String(n), frameId: 1, tab: { id: 1 } as chrome.tabs.Tab });
    ports.push(port); router.attach(port);
    port.receive({ v: 1, type: 'runtime.open', channelId: null, messageNo: 1, replyTo: null, payload: { kind: 'overlay', mountCapability: 'A'.repeat(43) } });
  }
  await settle(); assert.equal(router.contexts.length, 0); assert.ok(ports.every(p => p.disconnected));
  for (let n = 0; n < 9; n++) {
    const port = new TestPort({ id: extensionId, url: `chrome-extension://${extensionId}/popup/index.html` }); ports.push(port); router.attach(port);
    port.receive({ v: 1, type: 'runtime.open', channelId: null, messageNo: 1, replyTo: null, payload: { kind: 'popup' } });
  }
  await settle(); assert.equal(router.contexts.length, 8); for (const port of ports) port.disconnect();
});
test('port loss reports unknown outcome without silently resending the intent', async () => {
  const extensionId = 'a'.repeat(32); let effects = 0;
  const router = new RuntimeRouter(extensionId, { authorize: () => true, current: c => c.active,
    handle: async () => { effects++; return new Promise(() => {}); }, state() {}, closed() {} });
  const server = new TestPort({ id: extensionId, url: `chrome-extension://${extensionId}/popup/index.html` }), local = new TestPort();
  server.peer = local; local.peer = server; router.attach(server);
  const client = new RuntimeClient(local, () => {}, () => {});
  assert.equal((await client.open({ kind: 'popup' })).outcome.ok, true);
  const pending = client.request('session.leave', {}); await settle(); server.disconnect();
  assert.deepEqual((await pending).outcome, { ok: false, code: 'OUTCOME_UNKNOWN' }); assert.equal(effects, 1);
});
test('serialized preferences preserve concurrent local changes and deny offscreen/stale provenance', async () => {
  let stored: Preferences | undefined;
  const store = new PreferenceStore({ read: async () => stored, write: async value => { stored = value; } });
  await Promise.all([store.commit('popup', { target: 'color', color: 7 }, () => true),
    store.commit('shell', { target: 'position', position: { x: 0.1, y: 0.2 } }, () => true)]);
  assert.deepEqual(stored, { color: 7, position: { x: 0.1, y: 0.2 } });
  await assert.rejects(store.commit('offscreen', { target: 'color', color: 0 }, () => true), /UNAUTHORIZED/);
  await assert.rejects(store.commit('shell', { target: 'color', color: 0 }, () => true), /UNAUTHORIZED/);
  await assert.rejects(store.commit('popup', { target: 'color', color: 0 }, () => false), /UNAUTHORIZED/);
  assert.deepEqual(await store.read('shell', () => true), { position: { x: 0.1, y: 0.2 } });
});
