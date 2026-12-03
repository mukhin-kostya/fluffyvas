import test from 'node:test';
import assert from 'node:assert/strict';
import { CanvasVisibility } from '../../src/background/canvas-visibility.js';
import { SiteAccess } from '../../src/background/site-access.js';
import { authorizeRoomRequest, validateRoomRuntimeMessage } from '../../shared/runtime-schemas.js';
import { validateClientFrame } from '../../shared/service-schemas.js';

test('visibility persists independently and defaults preserve existing installations', async () => {
    let stored: unknown;
    const storage = { read: async () => stored, write: async (value: boolean) => { stored = value; } };
    const visibility = new CanvasVisibility(storage);
    assert.equal(visibility.enabled, false);
    await visibility.initialize();
    assert.equal(visibility.enabled, true);
    await visibility.set(false, () => true);
    const restarted = new CanvasVisibility(storage); await restarted.initialize();
    assert.equal(restarted.enabled, false);
    await assert.rejects(restarted.set(true, () => false), { code: 'UNAUTHORIZED' });
    assert.equal(stored, false);
    await restarted.set(true, () => true);
    assert.equal(stored, true);
});

test('corrupt visibility fails closed and failed writes retain the last confirmed value', async () => {
    const corrupt = new CanvasVisibility({ read: async () => 'false', write: async () => {} });
    await assert.rejects(corrupt.initialize(), { code: 'STORAGE_FAILED' });
    assert.equal(corrupt.enabled, false);
    const failed = new CanvasVisibility({ read: async () => false, write: async () => { throw new Error('FIXTURE_WRITE_FAILED'); } });
    await failed.initialize();
    await assert.rejects(failed.set(true, () => true), { code: 'STORAGE_FAILED' });
    assert.equal(failed.enabled, false);
});

test('hidden canvas cannot inject on focus refresh or an explicit forced injection', async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'chrome');
    Object.defineProperty(globalThis, 'chrome', { configurable: true, get() { throw new Error('UNEXPECTED_BROWSER_ACCESS'); } });
    try {
        const hidden = new SiteAccess(() => {}, () => false);
        await hidden.inject(); await hidden.inject(true);
    } finally {
        if (original) Object.defineProperty(globalThis, 'chrome', original); else Reflect.deleteProperty(globalThis, 'chrome');
    }
});

test('only popup controls change visibility or leave; schemas exclude page and service commands', () => {
    const envelope = { v: 2, channelId: 'A'.repeat(22), messageNo: 2, replyTo: null };
    for (const [type, payload] of [['canvas.visibility.read', {}], ['canvas.visibility.set', { enabled: false }], ['session.leave', {}]] as const) {
        const frame = validateRoomRuntimeMessage({ ...envelope, type, payload });
        assert.equal(authorizeRoomRequest('popup', frame), true);
        assert.equal(authorizeRoomRequest('overlay', frame), false);
        assert.equal(authorizeRoomRequest('shell', frame), false);
        assert.throws(() => validateClientFrame({ ...envelope, connectionId: null, roomId: null, type, payload }));
    }
    for (const payload of [{ enabled: 'false' }, { enabled: false, roomId: 'A'.repeat(22) }])
        assert.throws(() => validateRoomRuntimeMessage({ ...envelope, type: 'canvas.visibility.set', payload }));
});
