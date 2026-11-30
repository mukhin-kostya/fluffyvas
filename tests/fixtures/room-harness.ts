import { RoomDatabase } from '../../src/identity/database.js';
import { RoomJournal } from '../../src/background/room-journal.js';
import { RoomCoordinator } from '../../src/background/room-coordinator.js';
const NAME = 'fluffyvas-native-upgrade-fixture';
// Isolate schema/rollback probes from the concurrently running production worker.
const migrationFactory=new Proxy(indexedDB,{get(target,key){if(key==='open')return (_name:string,version?:number)=>target.open(NAME,version);const value=Reflect.get(target,key,target) as unknown;return typeof value==='function'?value.bind(target):value;}});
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
    const db = new RoomDatabase(migrationFactory);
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
        const reopened = new RoomDatabase(migrationFactory);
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
let coordinator:RoomCoordinator|null=null;
async function startRoom(){coordinator?.close();coordinator=new RoomCoordinator('ws://127.0.0.1:8787/v2/socket',()=>{});await coordinator.initialized;}
async function journalProbe(){
 const db=new RoomDatabase(),journal=new RoomJournal(db);
 const attempts=await Promise.allSettled([journal.begin('create',null),journal.begin('create',null)]);
 const current=await journal.snapshot(),requestId=current.pending!.requestId;
 const before=current.pending!.safeExpiryWall;await journal.pending(requestId,p=>{p.attemptStartedAtWall=Date.now();p.workDeadlineWall=Math.min(p.attemptStartedAtWall+30000,p.safeExpiryWall);});
 const unchanged=(await journal.snapshot()).pending!.safeExpiryWall===before;
 await journal.end();let lateRejected=false;try{await journal.nextAttempt(requestId);}catch{lateRejected=true;}
 const empty=await journal.snapshot();await db.close();
 return {semanticErrors:attempts.filter(r=>r.status==='rejected').every(r=>r.status==='rejected'&&r.reason?.code==='ALREADY_ACTIVE'),oneIntent:attempts.filter(r=>r.status==='fulfilled').length===1,unchanged,lateRejected,cleared:!empty.pending&&!empty.member};
}
async function corruptPurgeProbe(){
 const db=new RoomDatabase(),journal=new RoomJournal(db),pending=await journal.begin('create',null);
 await db.atomic(d=>{d.pendingAdmission={...pending,unexpected:true};d.ended={unexpected:true};});
 let cleared=false;try{await journal.end();const saved=await db.snapshot();cleared=saved.member==null&&saved.pendingAdmission==null;}catch{}
 await db.close();return {cleared};
}
async function expireRoom(){coordinator?.close();coordinator=null;const db=new RoomDatabase();await db.atomic(d=>{if(d.member&&typeof d.member==='object')d.member={...d.member,safeExpiryWall:Date.now()-1};});await db.close();await startRoom();}
async function leaveFailureProbe(){
 coordinator?.close();const db=new RoomDatabase(),journal=new RoomJournal(db);await journal.begin('create',null);coordinator=new RoomCoordinator('ws://127.0.0.1:8787/v2/socket',()=>{},db);await coordinator.initialized;
 const before=(await db.snapshot()).installation,original=IDBObjectStore.prototype.put;let firstFailed=false;
 try{IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){if(key==='pendingAdmission'&&value===null)throw new DOMException('Synthetic failure','QuotaExceededError');return original.call(this,value,key);};try{await coordinator.leave();}catch{firstFailed=true;}}finally{IDBObjectStore.prototype.put=original;}
 const retainedAfterFailure=(await db.snapshot()).pendingAdmission!=null,locked=coordinator.status().state==='error'&&coordinator.status().error==='STORAGE_FAILED'&&coordinator.status().deletion==='failed';
 await coordinator.leave();const after=await db.snapshot();coordinator.close();coordinator=null;await db.close();return {firstFailed,retainedAfterFailure,locked,purgedAfterRetry:after.pendingAdmission==null&&after.member==null,identityKept:JSON.stringify(before)===JSON.stringify(after.installation)};
}
async function pendingRoom() {
    coordinator?.close();
    const db = new RoomDatabase(), journal = new RoomJournal(db);
    await journal.begin('create', null);
    coordinator = new RoomCoordinator('ws://127.0.0.1:8787/v2/socket', () => {}, db);
    await coordinator.initialized;
}
async function retryLeaveProbe() {
    await pendingRoom();
    const current = coordinator!, original = current.journal.end.bind(current.journal);
    let release!: () => void, entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    current.journal.end = async (...args) => { entered(); await gate; return original(...args); };
    const leaving = current.leave();
    await started;
    const sameLeave = current.leave() === leaving;
    let retryRejected = false;
    try { await current.retry(); } catch (error) { retryRejected = (error as {code?: string}).code === 'ROOM_UNAVAILABLE'; }
    release(); await leaving;
    await new Promise(resolve => setTimeout(resolve, 50));
    const status = current.status();
    return { retryRejected, sameLeave, state: status.state, retryRequired: status.retryRequired, canvas: current.canvas() };
}
let updateHeld = false, releaseUpdate: (() => void) | null = null;
function holdUpdate() {
    updateHeld = false;
    const current = coordinator!, update = current.journal.update.bind(current.journal);
    const gate = new Promise<void>(resolve => { releaseUpdate = resolve; });
    current.journal.update = async (...args) => {
        const saved = await update(...args);
        if (!updateHeld) { updateHeld = true; await gate; }
        return saved;
    };
}
const originalPut = IDBObjectStore.prototype.put;
function failPurge(enabled: boolean) {
    IDBObjectStore.prototype.put = enabled ? function(this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
        if (key === 'member' && value === null) throw new DOMException('Synthetic purge failure', 'QuotaExceededError');
        return originalPut.call(this, value, key);
    } : originalPut;
}
const roomApi={holdUpdate,updateIsHeld:()=>updateHeld,releaseUpdate:()=>releaseUpdate?.(),pendingRoom,retryLeaveProbe,failPurge,leaveFailureProbe,expireRoom,migrationProbe,journalProbe,corruptPurgeProbe,startRoom,async draw(cells:import('../../shared/primitives.js').Cells){return coordinator!.draw(cells,()=>true);},canvas(){return coordinator!.canvas();},async create(){return coordinator!.create();},async join(invitation:string){return coordinator!.join(invitation);},status(){return coordinator!.status();},invitation(){return coordinator!.invitation();},async leave(){return coordinator!.leave();},async retry(){return coordinator!.retry();},stop(){coordinator?.close();coordinator=null;}};
Object.defineProperty(globalThis, '__fvRoomTest', { value: Object.freeze(roomApi), writable: false });
declare global {
    var __fvRoomTest: typeof roomApi;
}
