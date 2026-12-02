import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { hashInvitation, invitationRoomId, parseInvitation, randomInvitation } from '../../shared/invitation.js';

test('six-character invitations discard biased bytes and preserve all allowed symbols', () => {
    const code = randomInvitation(bytes => {
        bytes.fill(255);
        bytes.set([252, 253, 254, 255, 0, 25, 26, 35, 1, 2]);
        return bytes;
    });
    assert.equal(code, 'AZ09BC');
    assert.equal(parseInvitation(' \taz09bc\n').secret, code);
    for (const invalid of ['ABC12', 'ABC1234', 'AB-C12', 'AB C12', 'ABС123'])
        assert.throws(() => parseInvitation(invalid));
});

test('invitation locators use canonical base64url and a separate hash domain', () => {
    for (const code of ['ABC123', '000000', 'ZZZZZZ', '999999']) {
        const digest = createHash('sha256').update(JSON.stringify([2, 'invitation', code])).digest();
        assert.equal(hashInvitation(code), digest.toString('hex'));
        assert.equal(invitationRoomId(hashInvitation(code)), digest.subarray(0, 16).toString('base64url'));
    }
    assert.throws(() => hashInvitation('abc123'));
});
