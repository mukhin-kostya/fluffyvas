import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RuntimeRouter } from '../../src/background/runtime-router.js';
import { TestPort, settle } from '../fixtures/runtime-ports.js';
import { PreferenceStore } from '../../src/background/preferences.js';
import { commitPreferences } from '../../src/background/preference-commands.js';
import { ID } from '../fixtures/protocol.js';
import type { LocalContext } from '../../src/background/runtime-router.js';
test('actual offscreen and shell senders cannot impersonate local palette controls', async () => {
  const extensionId = 'a'.repeat(32), effects: string[] = [];
  const router = new RuntimeRouter(extensionId, { authorize: () => true, current: c => c.active,
    async handle(_context, message) { effects.push(message.type); return { accepted: true }; }, state() {}, closed() {} });
  for (const kind of ['offscreen', 'shell'] as const) {
    const port = new TestPort(kind === 'offscreen' ? { id: extensionId, url: `chrome-extension://${extensionId}/offscreen/index.html` } :
      { id: extensionId, url: 'https://fixture.test/', frameId: 0, documentId: 'parent', tab: { id: 1 } as chrome.tabs.Tab });
    router.attach(port); port.receive({ v: 1, type: 'runtime.open', channelId: null, messageNo: 1, replyTo: null, payload: { kind } }); await settle();
    const channelId = router.contexts.find(c => c.kind === kind)!.channelId;
    port.receive({ v: 1, type: 'preferences.commit', channelId, messageNo: 2, replyTo: null, payload: { target: 'color', color: 7 } });
    await settle(); assert.equal(port.disconnected, true);
  }
  assert.deepEqual(effects, []);
});
test('a view losing authority during preference read cannot save a later local write', async () => {
  let release!: () => void, writes = 0, bound = true;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const store = new PreferenceStore({ async read() { await gate; return undefined; }, async write() { writes++; } });
  const context = { kind: 'overlay', channelId: ID, active: true, tabId: 1, documentId: 'child', frameId: 1 } as LocalContext;
  const pending = commitPreferences(context, { target: 'color', color: 7 }, store, () => bound, () => true, () => {});
  bound = false; release(); await assert.rejects(pending, { code: 'UNAUTHORIZED' }); assert.equal(writes, 0);
});
test('old native document results cannot restore retired view authority', async () => {
  const { ActiveView } = await import('../../src/background/active-view.js');
  const retired: string[] = [], view = new ActiveView(reason => retired.push(reason));
  const shell = { kind: 'shell', active: true, tabId: 1, frameId: 0, documentId: 'old' } as LocalContext;
  const oldEpoch = view.epoch;
  assert.equal(view.commit(oldEpoch, { tabId: 1, windowId: 1, documentId: 'old', status: 'granted' }), true);
  assert.equal(view.current(shell), true); view.invalidate('document-changed');
  assert.equal(view.current(shell), false);
  assert.equal(view.commit(oldEpoch, { tabId: 1, windowId: 1, documentId: 'old', status: 'granted' }), false);
  view.commit(view.epoch, { tabId: 1, windowId: 1, documentId: 'new', status: 'granted' });
  assert.equal(view.current(shell), false); assert.equal(view.current({ ...shell, documentId: 'new' }), true);
  assert.ok(retired.includes('document-changed'));
});
test('offscreen Port replacement clears old command outcomes and never resends an uncertain intent', async () => {
  const extensionId = 'a'.repeat(32), router = new RuntimeRouter(extensionId, { authorize: () => true, current: c => c.active,
    async handle() { return { accepted: true }; }, state() {}, closed() {} });
  const open = async (kind: 'popup' | 'offscreen') => {
    const port = new TestPort({ id: extensionId, url: `chrome-extension://${extensionId}/${kind}/index.html` });
    router.attach(port); port.receive({ v: 1, type: 'runtime.open', channelId: null, messageNo: 1, replyTo: null, payload: { kind } }); await settle(); return port;
  };
  const popup = await open('popup'), first = await open('offscreen');
  const source = router.contexts.find(c => c.kind === 'popup')!;
  const pending = router.command(source, { v: 1, type: 'pair.create', channelId: source.channelId, messageNo: 2, replyTo: null, payload: { consent: true } },
    { type: 'pair.create', payload: { consent: true } });
  assert.equal(first.messages.filter(m => (m as { type: string }).type === 'coordinator.command').length, 1);
  first.disconnect(); assert.deepEqual(await pending, { ok: false, code: 'OUTCOME_UNKNOWN' });
  const second = await open('offscreen');
  assert.equal(second.messages.filter(m => (m as { type: string }).type === 'coordinator.command').length, 0);
  assert.notEqual((first.messages[0] as { channelId: string }).channelId, (second.messages[0] as { channelId: string }).channelId);
  popup.disconnect(); second.disconnect();
});
test('publishing during offscreen Port opening or loss cannot fail the peer coordinator', async () => {
  const { RuntimeEndpoint } = await import('../../src/offscreen/runtime-endpoint.js');
  const { status } = await import('../fixtures/protocol.js');
  const extensionId = 'a'.repeat(32); let events = 0, losses = 0;
  const router = new RuntimeRouter(extensionId, { authorize: () => true, current: c => c.active,
    async handle() { return { accepted: true }; }, state() { events++; }, closed() {} });
  const server = new TestPort({ id: extensionId, url: `chrome-extension://${extensionId}/offscreen/index.html` }), local = new TestPort();
  server.peer = local; local.peer = server; router.attach(server);
  const endpoint = new RuntimeEndpoint({ async handle() { return { accepted: true }; }, disconnected() { losses++; } });
  const opened = endpoint.connect(local); assert.doesNotThrow(() => endpoint.publish({ status, canvas: null }));
  await opened; endpoint.publish({ status, canvas: null }); await settle(); assert.equal(events, 1);
  server.disconnect(); assert.doesNotThrow(() => endpoint.publish({ status, canvas: null })); assert.equal(losses, 1);
});
