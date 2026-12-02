import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Store } from '../../server/src/store.js';
import { validateConfig } from '../../server/src/config.js';
const id = 'A'.repeat(22);
test('SQLite settings, bounded fixed records and real rollback survive reopening', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'fluffyvas-store-'));
    let store: Store | undefined;
    try {
        store = new Store(path.join(dir, 'state.sqlite'));
        assert.equal(store.settings().journal_mode, 'delete');
        assert.equal(store.settings().synchronous, 3);
        assert.equal(store.settings().secure_delete, 1);
        assert.throws(() => store!.transaction(() => { store!.putEnd({ roomId: id, creatorId: id, partnerId: null, creatorTokenHash: '0'.repeat(64), partnerTokenHash: null, endedAt: 1000, rejectUntil: 601000 }); throw new Error('cut'); }));
        assert.equal(store.getEnd(id), null);
        store.transaction(() => store!.putEnd({ roomId: id, creatorId: id, partnerId: null, creatorTokenHash: '0'.repeat(64), partnerTokenHash: null, endedAt: 1000, rejectUntil: 601000 }));
        store.close();
        store = new Store(path.join(dir, 'state.sqlite'));
        assert.equal(store.getEnd(id)?.endedAt, 1000);
        assert.throws(() => store!.transaction(() => Promise.resolve()));
    }
    finally {
        store?.close();
        await rm(dir, { recursive: true, force: true });
    }
});
test('deployment configuration rejects insecure/arbitrary origins and wildcard extension IDs', () => {
    const cfg = { SERVICE_ORIGIN: 'https://support.fluffyvas.dev', TLS_CERT_FILE: '/etc/cert', TLS_KEY_FILE: '/etc/key', STATE_DIRECTORY: '/var/lib/fv', GRANT_KEY_FILE: '/etc/grant', ALLOWED_EXTENSION_IDS: 'a'.repeat(32) };
    assert.equal(validateConfig(cfg).origin, cfg.SERVICE_ORIGIN);
    assert.equal(validateConfig(cfg).localTlsPort, undefined);
    assert.equal(validateConfig({ ...cfg, LOCAL_TLS_PORT: '8443' }).localTlsPort, 8443);
    for (const port of ['', '0', '443', '1023', '65536', '08443', '8443.0', '8443/path'])
        assert.throws(() => validateConfig({ ...cfg, LOCAL_TLS_PORT: port }));
    for (const origin of ['http://support.example.org', 'https://user:pass@support.example.org', 'https://support.fluffyvas.dev/path', 'https://example.com', 'https://support.fluffyvas.dev?x=1'])
        assert.throws(() => validateConfig({ ...cfg, SERVICE_ORIGIN: origin }));
    assert.throws(() => validateConfig({ ...cfg, ALLOWED_EXTENSION_IDS: '*' }));
});
import { DatabaseSync as Database } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
test('a real killed writer leaves a rollback journal that is recovered before reads', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'fluffyvas-hot-journal-')), file = path.join(dir, 'state.sqlite');
    let store: Store | undefined;
    try {
        store = new Store(file);
        store.transaction(() => store!.putEnd({ roomId: id, creatorId: id, partnerId: null, creatorTokenHash: '0'.repeat(64), partnerTokenHash: null, endedAt: 1000, rejectUntil: 601000 }));
        store.close();
        store = undefined;
        const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import {DatabaseSync as Database} from 'node:sqlite';
    const db=new Database(process.argv[1]);
    db.exec('PRAGMA cache_size=1;PRAGMA synchronous=EXTRA;BEGIN IMMEDIATE');
    const insert=db.prepare('INSERT INTO ends VALUES (?,?)');
    for(let i=0;i<100;i++)insert.run('synthetic-'+i,'x'.repeat(4096));
    process.kill(process.pid,'SIGKILL');
  `, file], { stdio: 'ignore' });
        assert.equal(child.signal, 'SIGKILL');
        assert.equal(existsSync(file + '-journal'), true);
        assert.ok(statSync(file + '-journal').size > 512);
        store = new Store(file);
        assert.equal(store.ends().length, 1);
        assert.equal(store.getEnd(id)?.endedAt, 1000);
        assert.equal(statSync(file).mode & 0o077, 0);
    }
    finally {
        store?.close();
        await rm(dir, { recursive: true, force: true });
    }
});
test('corrupt persisted room state is not returned as a valid room', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'fluffyvas-corrupt-')), file = path.join(dir, 'state.sqlite');
    let store: Store | undefined;
    try {
        store = new Store(file);
        store.close();
        store = undefined;
        const raw = new Database(file);
        raw.prepare('INSERT INTO rooms VALUES (?,?)').run(id, '{"unexpected":true}');
        raw.close();
        store = new Store(file);
        assert.throws(() => store!.getRoom(id), /STORAGE_FAILED/);
    }
    finally {
        store?.close();
        await rm(dir, { recursive: true, force: true });
    }
});
