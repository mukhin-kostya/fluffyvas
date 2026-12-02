import { parseInvitation, hashInvitation, invitationRoomId } from '../../shared/invitation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { boundedValue, parseJson, isId, isToken } from '../../shared/primitives.js';
import { gridHash, operationHash } from '../../shared/canonical.js';
import { validateClientFrame, validateServerFrame } from '../../shared/service-schemas.js';
const id = 'A'.repeat(22), token = 'A'.repeat(43);
const open = { v: 2, type: 'room.resume', roomId: id, connectionId: null, messageNo: 1, replyTo: null,
    payload: { memberId: id, memberToken: token, connectionAttempt: 1, retryConsent: false } };
test('canonical capability encodings and invitation normalization are exact', () => {
    assert.equal(isId(id), true);
    assert.equal(isId('B'.repeat(22)), false);
    assert.equal(isToken(token), true);
    assert.equal(isToken('B'.repeat(43)), false);
    assert.deepEqual(parseInvitation(' \nabC123\t'), { roomId: invitationRoomId(hashInvitation('ABC123')), secret: 'ABC123' });
    for (const bad of [`FV1:${id}.${token}`, `FV2:${id}.${token}`, 'ABCDE', 'ABCDEFG', 'AB_CD1', 'АBC123', 'AB C12', 'a'.repeat(257)])
        assert.throws(() => parseInvitation(bad));
});
test('service schemas reject extra fields, unknown types and invalid directional payloads', () => {
    assert.equal(validateClientFrame(open).type, 'room.resume');
    for (const value of [{ ...open, extra: true }, { ...open, type: 'preferences.commit' },
        { ...open, messageNo: 0 }, { ...open, payload: { ...open.payload, url: 'https://example.com' } },
        { ...open, payload: { ...open.payload, connectionAttempt: 1.5 } }, { ...open, payload: { ...open.payload, retryConsent: 'false' } }])
        assert.throws(() => validateClientFrame(value));
    assert.throws(() => validateServerFrame(open));
});
test('JSON bounds reject duplicate/prototype keys and non-integer numeric tokens before effects', () => {
    for (const text of ['{"x":1,"x":2}', '{"x":1,"\\u0078":2}', '{"__proto__":{}}', '{"n":1e2}', '{"n":1.0}', '{"n":9007199254740992}', '[[[[[[[[[0]]]]]]]]]'])
        assert.throws(() => parseJson(text));
    assert.throws(() => parseJson(JSON.stringify({ x: 'a'.repeat(257) })));
    assert.throws(() => parseJson(JSON.stringify({ x: Array(129).fill(0) })));
    assert.throws(() => parseJson(' '.repeat(16385)));
    assert.throws(() => boundedValue(Object.defineProperty({}, 'x', { enumerable: true, get() { throw new Error('Getter must not run'); } })));
    const cyclic: Record<string, unknown> = {};
    cyclic.x = cyclic;
    assert.throws(() => boundedValue(cyclic));
    const symbol = { [Symbol('bad')]: 1 };
    assert.throws(() => boundedValue(symbol));
});
test('hash domains bind room, member, counter and canonical cell order', () => {
    const pixels = '0'.repeat(4096), cells: [
        number,
        number
    ][] = [[0, 2]];
    assert.match(gridHash(id, 0, pixels), /^[0-9a-f]{64}$/);
    assert.notEqual(gridHash(id, 0, pixels), gridHash(id, 1, pixels));
    assert.notEqual(operationHash(id, id, 1, id, cells), operationHash(id, id, 2, id, cells));
    assert.throws(() => operationHash(id, id, 1, id, [[2, 1], [1, 1]]));
});
import { applyCells } from '../../shared/grid.js';
test('largest current snapshot envelopes stay within parsing and schema budgets', () => {
    const max = Number.MAX_SAFE_INTEGER, partner = 'B'.repeat(21) + 'A';
    const pixels = '0'.repeat(4096), confirmed = { revision: max - 2, pixels, hash: gridHash(id, max - 2, pixels) };
    const a: [
        number,
        number
    ][] = Array.from({ length: 128 }, (_, i) => [3968 + i, 7]);
    const b: [
        number,
        number
    ][] = Array.from({ length: 128 }, (_, i) => [3968 + i, 6]);
    const middle = applyCells(id, confirmed, a), head = applyCells(id, middle, b);
    const r = (member: string, cells: [
        number,
        number
    ][], revision: number, hash: string) => ({ counter: max, operationId: id, operationDigest: operationHash(id, member, max, id, cells), revision, hash, cells });
    const frame = { v: 2, type: 'room.opened', roomId: id, connectionId: id, messageNo: max, replyTo: max,
        payload: { memberId: id, role: 'creator', connectionAttempt: max, view: { phase: 'synchronizing', creatorId: id, partnerId: partner, head, confirmed,
                creatorReceipt: r(id, a, middle.revision, middle.hash), partnerReceipt: r(partner, b, head.revision, head.hash),
                invitationRemainingMs: 300000, pairingRemainingMs: 30000, recoveryRemainingMs: 600000, retryRequired: false } } };
    assert.ok(boundedValue(frame) <= 16384);
    assert.equal(validateServerFrame(parseJson(JSON.stringify(frame))).type, 'room.opened');
});
