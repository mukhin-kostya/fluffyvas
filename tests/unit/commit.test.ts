import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareOperation, classifyOperation, commitCandidate, transactionAck, matchesAck, wireState } from '../../src/protocol/sequencer.js';
import { validatePreparation } from '../../src/protocol/follower.js';
import { blankSnapshot, sameState } from '../../src/protocol/grid.js';
import { operationDigest } from '../../src/protocol/digests.js';
import { ID, ACTOR, OP, HASH } from '../fixtures/protocol.js';
import type { Operation, Session } from '../../src/protocol/model.js';
import { BufferGate } from '../../src/offscreen/send-queue.js';
import { canvasPair } from '../fixtures/canvas.js';
async function session(): Promise<Session> {
  return { sessionId: ID, ownerParticipantId: ID, guestParticipantId: ACTOR, ownerInstallationId: ID, guestInstallationId: ACTOR,
    role: 'owner', localFingerprint: HASH, peerFingerprint: HASH, established: true, issuedGeneration: 0, lastAuthenticatedGeneration: 0,
    lastMutualContactWallTime: 1, recoveryExpiresAt: 600001, lastSeenWallTime: 1, nextLocalCounter: 1, committed: await blankSnapshot(ID), prepared: null };
}
async function operation(actorId = ID, counter = 1, color = 1): Promise<Operation> {
  const value = { actorId, counter, operationId: OP, cells: [[0, color]] as const };
  return { ...value, operationDigest: await operationDigest(ID, value) };
}
test('owner sequencing deterministically resolves same-cell conflicts and preserves durable actor stamps', async () => {
  const current = await session(); const first = await operation();
  const prepared = await prepareOperation(current, first);
  assert.equal(current.committed.grid[0], 0); assert.equal(prepared.grid[0], 1); assert.equal(prepared.revision, 1);
  const committed = await commitCandidate(current, prepared); current.committed = committed;
  const second = await prepareOperation(current, await operation(ACTOR, 1, 7)); current.committed = await commitCandidate(current, second);
  assert.equal(current.committed.grid[0], 7); assert.equal(current.committed.revision, 2);
  assert.equal(current.committed.lastOperations.owner?.counter, 1); assert.equal(current.committed.lastOperations.guest?.counter, 1);
});
test('exact operation retry is a no-effect result across generations while altered retained work is rejected', async () => {
  const current = await session(), op = await operation(); current.committed = await commitCandidate(current, await prepareOperation(current, op));
  current.lastAuthenticatedGeneration = 2;
  assert.equal(await classifyOperation(current, op), 'duplicate');
  await assert.rejects(classifyOperation(current, { ...op, cells: [[0, 7]] }));
  const newer = await operation(ID, 3); current.committed = await commitCandidate(current, await prepareOperation(current, newer));
  assert.equal(await classifyOperation(current, op), 'stale');
});
test('guest-attributed preparations must match the reserved outstanding local operation', async () => {
  const owner = await session(), guest = { ...owner, role: 'guest' as const }, op = await operation(ACTOR);
  const prepared = await prepareOperation(owner, op);
  const payload = { base: wireState(owner.committed), next: wireState(prepared), operation: op };
  await assert.rejects(validatePreparation(guest, payload, null));
  const accepted = await validatePreparation(guest, payload, op); assert.ok(sameState(accepted, prepared));
  await assert.rejects(validatePreparation(guest, { ...payload, next: { ...payload.next, hash: HASH } }, op));
  await assert.rejects(validatePreparation(guest, { ...payload, operation: await operation(ACTOR, 2) }, op));
});
test('every transaction acknowledgment binds its actual message reference, revision, hash and operation', async () => {
  const current = await session(), prepared = await prepareOperation(current, await operation());
  const ack = transactionAck(7, prepared);
  assert.equal(matchesAck(ack, 7, prepared), true);
  for (const changed of [{ refMessageNo: 6 }, { revision: 2 }, { hash: HASH }, { operationDigest: HASH }, { operationId: ACTOR }]) {
    assert.equal(matchesAck({ ...ack, ...changed }, 7, prepared), false);
  }
});
test('outgoing pressure pauses at 64 KiB and resumes only below the 16 KiB low watermark', () => {
  const gate = new BufferGate(); assert.equal(gate.blocked(65535), false); assert.equal(gate.blocked(65536), true);
  assert.equal(gate.blocked(32768), true); assert.equal(gate.blocked(16384), true); assert.equal(gate.blocked(16383), false);
});
test('durable commit survives a lost final ACK while the owner still reports pending', async () => {
  const pair = await canvasPair();
  try {
    await pair.owner.propose([{ index: 0, color: 2 }]);
    await pair.deliver(); await pair.deliver();
    assert.equal(pair.records.owner.committed.revision, 1); assert.equal(pair.owner.visible.revision, 0);
    assert.equal(pair.records.guest.committed.revision, 0); assert.equal(pair.records.guest.prepared?.revision, 1);
    await pair.deliver(); assert.equal(pair.guest.visible.revision, 1); assert.equal(pair.owner.pendingCells, 1);
    pair.wire.length = 0; pair.owner.stop(); assert.equal(pair.records.owner.committed.revision, 1);
    assert.equal(pair.records.guest.committed.revision, 1); assert.equal(pair.records.owner.committed.hash, pair.records.guest.committed.hash);
  } finally { pair.close(); }
});
test('every durable write cut prevents its dependent wire response without rolling back an owner decision', async () => {
  for (const cut of ['owner:prepare', 'guest:prepare', 'owner:commit', 'guest:commit']) {
    const pair = await canvasPair(cut);
    try {
      const started = pair.owner.propose([{ index: 0, color: 2 }]);
      if (cut === 'owner:prepare') { await assert.rejects(started); assert.equal(pair.wire.length, 0); }
      else {
        await started;
        if (cut === 'guest:prepare') await assert.rejects(pair.deliver());
        else {
          await pair.deliver();
          if (cut === 'owner:commit') await assert.rejects(pair.deliver());
          else { await pair.deliver(); await assert.rejects(pair.deliver()); }
        }
      }
      assert.equal(pair.records.owner.committed.revision, cut === 'guest:commit' ? 1 : 0);
      assert.equal(pair.records.guest.committed.revision, 0);
      assert.equal(pair.wire.length, 0); assert.equal(pair.owner.visible.revision, 0); assert.equal(pair.guest.visible.revision, 0);
      assert.equal(pair.records.owner.nextLocalCounter, 2);
    } finally { pair.close(); }
  }
});
test('simultaneous owner and guest proposals retain receipt ordering with exactly one prepared revision', async () => {
  const pair = await canvasPair();
  try {
    await pair.owner.propose([{ index: 0, color: 2 }]); await pair.guest.propose([{ index: 0, color: 7 }]);
    await pair.flush(); assert.equal(pair.owner.visible.revision, 2); assert.equal(pair.guest.visible.revision, 2);
    assert.equal(pair.owner.visible.grid[0], 7); assert.equal(pair.guest.visible.grid[0], 7);
    assert.deepEqual(pair.writes, ['owner:prepare', 'guest:prepare', 'owner:commit', 'guest:commit', 'owner:prepare', 'guest:prepare', 'owner:commit', 'guest:commit']);
  } finally { pair.close(); }
});
