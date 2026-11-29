import { RoomDatabase } from '../../src/identity/database.js';
const NAME = 'fluffyvas-v1';
const localPreferences = { position: { x: 0.3, y: 0.7 }, color: 5 };
async function migrationProbe(mode: 'active' | 'pending' | 'unsafe-admission' | 'corrupt-identity' | 'write-failure' = 'active') {
    await chrome.storage.local.set({ preferences: localPreferences, roomFixtureSentinel: true });
    await new Promise<void>((resolve, reject) => { const r = indexedDB.deleteDatabase(NAME); r.onsuccess = () => resolve(); r.onerror = r.onblocked = () => reject(new Error('FIXTURE_DELETE_FAILED')); });
    const legacy = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => r.result.createObjectStore('records'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(new Error('FIXTURE_LEGACY_FAILED')); });
    legacy.onversionchange = () => legacy.close();
    const algorithm: EcKeyGenParams = { name: 'ECDSA', namedCurve: 'P-256' };
    const localCertificate = await RTCPeerConnection.generateCertificate(algorithm);
    await new Promise<void>((resolve, reject) => {
        const tx = legacy.transaction('records', 'readwrite'), s = tx.objectStore('records');
        s.put({ installationId: mode === 'corrupt-identity' ? 'bad' : 'A'.repeat(22) }, 'installation');
        s.put({ synthetic: mode }, 'session');
        s.put({ localCertificate }, 'sessionKey');
        s.put({ synthetic: 'marker' }, 'replayMarkers');
        s.put({ sentinel: true }, 'unrelated');
        const wall = Date.now();
        s.put({ v: 1, lastSeenClock: mode === 'unsafe-admission' ? wall + 60000 : wall, generationStarts: [wall], invalidImports: [wall] }, 'localAdmission');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(new Error('FIXTURE_SEED_FAILED'));
    });
    const db = new RoomDatabase();
    if (mode === 'corrupt-identity' || mode === 'write-failure') {
        const original=IDBObjectStore.prototype.put;
        if(mode==='write-failure')IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
            if(key==='migration')throw new DOMException('Synthetic write failure','QuotaExceededError');
            return original.call(this,value,key);
        };

        let failed = false;
        try {
            await db.snapshot();
        }
        catch {
            failed = true;
        } finally {IDBObjectStore.prototype.put=original;}
        const old = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open(NAME, 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(new Error('FIXTURE_RECOVERY_FAILED')); });
        const intact = await new Promise<boolean>(resolve => { const tx = old.transaction('records', 'readonly'), a = tx.objectStore('records').get('session'), b = tx.objectStore('records').get('migration'); tx.oncomplete = () => resolve(a.result !== undefined && b.result === undefined); });
        old.close();
        return { failed, intact };
    }
    const snapshot = await db.snapshot();
    const prefs = await chrome.storage.local.get(['preferences', 'roomFixtureSentinel']);
    const preference = prefs.preferences as {
        position?: {
            x?: number;
            y?: number;
        };
        color?: number;
    } | undefined;
    if (preference?.position?.x !== 0.3 || preference.position.y !== 0.7 || preference.color !== 5 || prefs.roomFixtureSentinel !== true)
        throw new Error('FIXTURE_PREFERENCES_CHANGED');
    const native = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open(NAME, 2); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(new Error('FIXTURE_OPEN_FAILED')); });
    const found = await new Promise<unknown[]>((resolve, reject) => {
        const tx = native.transaction('records', 'readonly');
        const keys = ['session', 'sessionKey', 'replayMarkers', 'unrelated'];
        const requests = keys.map(k => tx.objectStore('records').get(k));
        tx.oncomplete = () => resolve(requests.map(r => r.result as unknown));
        tx.onerror = () => reject(new Error('FIXTURE_READ_FAILED'));
    });
    const version = native.version;
    native.close();
    await db.close();
    if (mode === 'unsafe-admission') {
        const limits = snapshot.admissionLimits as {
            generationStarts: number[];
            invalidJoins: number[];
        };
        const reopened = new RoomDatabase();
        const again = (await reopened.snapshot()).admissionLimits;
        await reopened.close();
        return { generationCount: limits.generationStarts.length, invalidCount: limits.invalidJoins.length, unchanged: JSON.stringify(again) === JSON.stringify(snapshot.admissionLimits) };
    }
    const oldWriterBlocked = await new Promise<boolean>(resolve => { const r = indexedDB.open(NAME, 1); r.onerror = () => resolve(r.error?.name === 'VersionError'); r.onsuccess = () => { r.result.close(); resolve(false); }; });
    return { version, legacyPurged: found.slice(0, 3).every(v => v === undefined), identityPreserved: (snapshot.installation as {
            id: string;
        }).id === 'A'.repeat(22), unrelatedPreserved: (found[3] as {
            sentinel: boolean;
        }).sentinel, oldWriterBlocked };
}
Object.defineProperty(globalThis, '__fvRoomTest', { value: Object.freeze({ migrationProbe }), writable: false });
declare global {
    var __fvRoomTest: {
        migrationProbe: typeof migrationProbe;
    };
}
