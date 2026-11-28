import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePeerFrame, validatePeerMessage, validatePeerContext, canonicalPeerFrame } from '../../src/protocol/peer-validation.js';
import { authorizeRuntimeRequest, runtimeObjectSize, validateRuntimeMessage } from '../../src/protocol/runtime-validation.js';
import { decodeBundle, encodeBundle } from '../../src/protocol/manual-codec.js';
import { operationDigest, snapshotDigest } from '../../src/protocol/digests.js';
import { applyCells, pixelsToGrid, gridToPixels } from '../../src/protocol/grid.js';
import { utf8Length } from '../../src/protocol/validation.js';
import { ID, ACTOR, OP, HASH, CAP, frame, payloads, operation, offer, runtime, state, status } from '../fixtures/protocol.js';
import type { PeerType } from '../../src/protocol/model.js';

test('all fourteen closed peer schemas accept canonical frames and reject extra fields', () => {
  assert.equal(Object.keys(payloads).length, 14);
  for (const type of Object.keys(payloads) as PeerType[]) {
    const valid = validatePeerMessage(frame(type));
    assert.deepEqual(decodePeerFrame(canonicalPeerFrame(valid)), valid);
    assert.throws(() => validatePeerMessage({ ...frame(type), ignored: true }));
    assert.throws(() => validatePeerMessage({ ...frame(type), payload: { ...payloads[type], ignored: true } }));
  }
  for (const type of ['fetch', 'preferences.commit', '__proto__', 'constructor']) assert.throws(() => validatePeerMessage({ ...frame('leave'), type }));
});
test('duplicate escaped keys, UTF8 limits, depth, unsafe counters and palette boundaries fail before effects', () => {
  const text = JSON.stringify(frame('ping'));
  assert.doesNotThrow(() => decodePeerFrame(text.padEnd(16 * 1024, ' ')));
  assert.throws(() => decodePeerFrame(text.replace('"v":1', '"v":1,"\\u0076":1')));
  assert.throws(() => decodePeerFrame(' '.repeat(16 * 1024) + text));
  assert.throws(() => decodePeerFrame(text.replace('"payload":', '"payload":[[[[[[]]]]],"bad":')));
  for (const messageNo of [0, -1, 0.1, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => validatePeerMessage({ ...frame('leave'), messageNo }));
  for (const cells of [[], Array(129).fill([0, 1]), [[4096, 0]], [[0, 8]], [[-1, 1]]]) assert.throws(() => validatePeerMessage({ ...frame('proposal'), payload: { ...operation, cells } }));
  assert.doesNotThrow(() => validatePeerMessage({ ...frame('proposal'), payload: { ...operation, cells: Array(128).fill([4095, 7]) } }));
  assert.equal(utf8Length('🐈', 4), 4);
  assert.throws(() => utf8Length('🐈', 3)); assert.throws(() => utf8Length('\ud800'));
});
test('role, session and generation are checked separately from shape', () => {
  assert.throws(() => validatePeerContext(validatePeerMessage(frame('prepare')), ID, 0, 'guest'));
  assert.throws(() => validatePeerContext(validatePeerMessage(frame('ping')), OP, 0, 'guest'));
  assert.throws(() => validatePeerContext(validatePeerMessage(frame('ping')), ID, 1, 'guest'));
});
test('runtime traversal does not execute accessors or accept cycles, sparse arrays, prototypes or unknown fields', () => {
  let reads = 0;
  const hostile = Object.defineProperty({}, 'payload', { enumerable: true, get() { reads++; return {}; } });
  assert.throws(() => validateRuntimeMessage(hostile)); assert.equal(reads, 0);
  const cycle: unknown[] = []; cycle.push(cycle);
  for (const input of [cycle, Array(1), new Date(), { constructor: {} }, { a: undefined }, { a: Infinity }]) assert.throws(() => runtimeObjectSize(input));
  assert.throws(() => validateRuntimeMessage({ ...runtime('preferences.read'), extra: 1 }));
  const open = { ...runtime('runtime.open', { kind: 'overlay', mountCapability: CAP }, 1), channelId: null };
  assert.doesNotThrow(() => validateRuntimeMessage(open));
  assert.doesNotThrow(() => validateRuntimeMessage(runtime('pair.acceptReply', { code: 'x'.repeat(96 * 1024) })));
  assert.throws(() => validateRuntimeMessage(runtime('pair.acceptReply', { code: 'x'.repeat(96 * 1024 + 1) })));
});
test('runtime permissions and UI DTOs reject offscreen writes and inconsistent readiness', () => {
  const write = validateRuntimeMessage(runtime('preferences.commit', { target: 'color', color: 7 }));
  assert.throws(() => authorizeRuntimeRequest(write, 'offscreen')); assert.throws(() => authorizeRuntimeRequest(write, 'shell'));
  assert.doesNotThrow(() => authorizeRuntimeRequest(write, 'popup'));
  const view = { canvas: { kind: 'snapshot', value: { sessionId: ID, generation: 0, revision: 0, pixels: '0'.repeat(4096) } },
    status, preferences: { position: { x: 0.5, y: 0.5 }, color: 1 }, lease: null };
  assert.doesNotThrow(() => validateRuntimeMessage(runtime('view.state', { state: view })));
  assert.throws(() => validateRuntimeMessage(runtime('view.state', { state: { ...view, status: { ...status, drawingEnabled: true } } })));
  assert.throws(() => validateRuntimeMessage(runtime('draw.propose', { leaseId: CAP, sessionId: ID, generation: 0, cells: [{ index: 1, color: 0 }, { index: 1, color: 1 }] })));
});
test('pending-code reads have an empty payload and remain restricted to the exact popup route', () => {
  const read = validateRuntimeMessage(runtime('pair.readCode'));
  assert.doesNotThrow(() => authorizeRuntimeRequest(read, 'popup'));
  for (const kind of ['shell', 'overlay', 'offscreen'] as const) assert.throws(() => authorizeRuntimeRequest(read, kind));
  assert.throws(() => validateRuntimeMessage(runtime('pair.readCode', { sessionId: ID })));
  assert.throws(() => validateRuntimeMessage(runtime('coordinator.command', { requestKey: { channelId: ID, messageNo: 1 },
    source: 'overlay', command: { type: 'pair.readCode', payload: {} } })));
});
test('manual codes roundtrip all four kinds, bind exact decoded bytes, and clamp deadlines', async () => {
  for (const kind of ['offer', 'answer', 'resume-offer', 'resume-answer'] as const) {
    const answer = kind.endsWith('answer');
    const input = { ...offer, kind, generation: kind.startsWith('resume-') ? 1 : 0,
      messageNo: answer ? 2 as const : 1 as const, role: answer ? 'guest' as const : 'owner' as const,
      ...(answer ? { offerHash: HASH, ownerFingerprint: HASH } : {}) };
    const encoded = encodeBundle(input), decoded = await decodeBundle(encoded, 100_000, 2000);
    assert.deepEqual(decoded.bundle, input); assert.equal(decoded.remainingMs, kind.startsWith('resume-') ? 2000 : 600_000);
    const bytes = Buffer.from(encoded.slice(4), 'base64url');
    assert.equal(decoded.hash, await crypto.subtle.digest('SHA-256', bytes).then(b => Buffer.from(b).toString('hex')));
    const changed = 'FV1:' + Buffer.from(' ' + bytes.toString()).toString('base64url');
    assert.notEqual((await decodeBundle(changed, 100_000)).hash, decoded.hash);
  }
});
test('manual code malformed/extra/duplicate/base64/media/expired/future cases are safe typed errors', async () => {
  const raw = (text: string) => 'FV1:' + Buffer.from(text).toString('base64url');
  const json = JSON.stringify(offer), encoded = encodeBundle(offer);
  for (const input of [encoded + '=', raw(json.replace('"v":1', '"v":1,"v":1')), raw(json.replace('"v":1', '"v":1e0')),
    raw(JSON.stringify({ ...offer, extra: 1 })), raw(JSON.stringify({ ...offer, sdp: offer.sdp + 'm=audio 9 RTP/AVP 0\r\n' })), 'FV1:' + 'A'.repeat(96 * 1024)]) {
    await assert.rejects(decodeBundle(input, 100_000), /INVALID_CODE/);
  }
  await assert.rejects(decodeBundle(encoded, 700_000), /EXPIRED_CODE/);
  await assert.rejects(decodeBundle(encoded, 69_999), /INVALID_CODE/);
  assert.equal((await decodeBundle(' \n' + encoded + '\t', 70_000)).remainingMs, 600_000);
});
test('canonical binary digest vectors and ordered repeated cells match the contract', async () => {
  // Vectors generated independently with Python struct.pack and hashlib.
  assert.equal(await snapshotDigest(ID, state, new Uint8Array(4096)), '3ec51d064ebeb8c5b88e8093dd0f2da2583c59873af221ad0fcd29a5935beb3b');
  assert.equal(await operationDigest(ID, { actorId: ACTOR, counter: 1, operationId: OP, cells: [[0, 1], [4095, 7]] }), '518b02cb8ee652408f12c78c78b3b01678b00fe35fae8dafa39bab183433eadf');
  const source = new Uint8Array(4096), grid = applyCells(source, [[0, 1], [0, 7]]);
  assert.equal(source[0], 0); assert.equal(grid[0], 7); assert.deepEqual(pixelsToGrid(gridToPixels(grid)), grid);
});
