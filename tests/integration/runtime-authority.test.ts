import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RuntimeRouter } from '../../src/background/runtime-router.js';
import { TestPort, settle } from '../fixtures/runtime-ports.js';
import { PreferenceStore } from '../../src/background/preferences.js';
import { commitPreferences } from '../../src/background/preference-commands.js';
import { ID } from '../fixtures/protocol.js';
import type { LocalContext } from '../../src/background/runtime-router.js';
import { RuntimeClient } from '../../src/protocol/runtime-client.js';
import { RuntimeEndpoint } from '../../src/offscreen/runtime-endpoint.js';
import { DomainError } from '../../src/protocol/errors.js';
import type { CoordinatorState, Outcome, RuntimeMessage } from '../../src/protocol/model.js';
import { status } from '../fixtures/protocol.js';
test('ordinary requests from multiple channels cannot consume the coordinator Leave slot', { timeout: 5000 }, async () => {
  const extensionId = 'a'.repeat(32); let leaveCount = 0, release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const router: RuntimeRouter = new RuntimeRouter(extensionId, { authorize: () => true, current: c => c.active, state() {}, closed() {},
    async handle(context, message) {
      assert.ok(message.type === 'view.read' || message.type === 'session.leave');
      const outcome = await router.command(context, message, { type: message.type, payload: {} });
      if (!outcome.ok) throw new DomainError(outcome.code); return outcome.result;
    } });
  const connect = (kind: 'offscreen' | 'popup') => {
    const server = new TestPort({ id: extensionId, url: `chrome-extension://${extensionId}/${kind}/index.html` }), client = new TestPort();
    server.peer = client; client.peer = server; router.attach(server); return { server, client };
  };
  const core = connect('offscreen');
  const endpoint = new RuntimeEndpoint({ async handle(_source, _key, command) {
    if (command.type === 'session.leave') { leaveCount++; endpoint.clear('session'); release(); return { accepted: true }; }
    await blocked; return { status, canvas: null } as CoordinatorState;
  }, disconnected() {} });
  const first = connect('popup'), second = connect('popup');
  const one = new RuntimeClient(first.client, () => {}, () => {}), two = new RuntimeClient(second.client, () => {}, () => {});
  try {
    await endpoint.connect(core.client); await one.open({ kind: 'popup' }); await two.open({ kind: 'popup' });
    const waiting = Array.from({ length: 15 }, () => one.request('view.read', {})); await settle();
    const ordinary = await two.request('view.read', {}); assert.deepEqual(ordinary.outcome, { ok: false, code: 'BUSY' });
    const left = await two.request('session.leave', {}); assert.deepEqual(left.outcome, { ok: true, result: { accepted: true } });
    assert.equal(leaveCount, 1); assert.equal(core.server.disconnected, false);
    const outcomes: Outcome[] = (await Promise.all(waiting)).map(value => value.outcome);
    assert.ok(outcomes.every(value => !value.ok && value.code === 'STALE_ATTEMPT'));
    const commands = core.server.messages as RuntimeMessage[];
    assert.equal(commands.filter(value => value.type === 'coordinator.command').length, 16);
    assert.equal(commands.filter(value => value.type === 'coordinator.command' && value.payload.command.type === 'session.leave').length, 1);
  } finally { release(); one.close(); two.close(); endpoint.close(); }
});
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
