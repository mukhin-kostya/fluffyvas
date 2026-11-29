import { DatabaseSync as Database } from 'node:sqlite';
import { openSync, closeSync, lstatSync, mkdirSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { ServiceFault, requireValue } from '../../shared/primitives.js';
import { validateRoom, validatePrepare, validateEnd } from './records.js';
import type { RoomRecord, PrepareRecord, EndRecord } from './records.js';
export class Store {
    private readonly db: Database;
    private active = false;
    constructor(filename: string) {
        mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
        const directory = lstatSync(path.dirname(filename));
        requireValue(directory.isDirectory() && (directory.mode & 0o077) === 0, 'STORAGE_FAILED');
        try {
            closeSync(openSync(filename, 'wx', 0o600));
        }
        catch (e) {
            if ((e as NodeJS.ErrnoException).code !== 'EEXIST')
                throw new ServiceFault('STORAGE_FAILED');
        }
        const file = lstatSync(filename);
        requireValue(file.isFile() && !file.isSymbolicLink() && (file.mode & 0o077) === 0, 'STORAGE_FAILED');
        this.db = new Database(filename, { allowExtension: false, defensive: true });
        try {
            this.db.exec('PRAGMA page_size=4096; PRAGMA max_page_count=4096; PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA; PRAGMA secure_delete=ON; PRAGMA temp_store=MEMORY; PRAGMA busy_timeout=2000;');
            const s = this.settings();
            requireValue(s.journal_mode === 'delete' && s.synchronous === 3 && s.secure_delete === 1 && s.temp_store === 2, 'STORAGE_FAILED');
            this.db.exec('CREATE TABLE IF NOT EXISTS rooms (roomId TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS prepares (requestId TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS ends (roomId TEXT PRIMARY KEY, body TEXT NOT NULL);');
            chmodSync(filename, 0o600);
        }
        catch {
            this.db.close();
            throw new ServiceFault('STORAGE_FAILED');
        }
    }
    settings(): Record<string, string | number | bigint | null | Uint8Array> {
        const result: Record<string, string | number | bigint | null | Uint8Array> = {};
        for (const name of ['journal_mode', 'synchronous', 'secure_delete', 'temp_store', 'max_page_count'])
            result[name] = this.db.prepare(`PRAGMA ${name}`).get()![name]!;
        return result;
    }
    transaction<T>(mutate: () => T): T {
        requireValue(!this.active, 'STORAGE_FAILED');
        this.db.exec('BEGIN IMMEDIATE');
        this.active = true;
        try {
            const result = mutate();
            requireValue(!(result instanceof Promise), 'STORAGE_FAILED');
            this.db.exec('COMMIT');
            return result;
        }
        catch (e) {
            try {
                this.db.exec('ROLLBACK');
            }
            catch {
                throw new ServiceFault('STORAGE_FAILED');
            }
            throw e;
        }
        finally {
            this.active = false;
        }
    }
    private decode<T>(row: Record<string, unknown> | undefined, validate: (v: unknown) => T): T | null {
        if (!row)
            return null;
        try {
            requireValue(typeof row.body === 'string' && Buffer.byteLength(row.body) <= 32768);
            return validate(JSON.parse(row.body) as unknown);
        }
        catch {
            throw new ServiceFault('STORAGE_FAILED');
        }
    }
    getRoom(id: string): RoomRecord | null { return this.decode(this.db.prepare('SELECT body FROM rooms WHERE roomId=?').get(id), validateRoom); }
    getPrepare(id: string): PrepareRecord | null { return this.decode(this.db.prepare('SELECT body FROM prepares WHERE requestId=?').get(id), validatePrepare); }
    getEnd(id: string): EndRecord | null { return this.decode(this.db.prepare('SELECT body FROM ends WHERE roomId=?').get(id), validateEnd); }
    rooms(): RoomRecord[] { const rows = this.db.prepare('SELECT body FROM rooms LIMIT 9').all(); requireValue(rows.length <= 8, 'STORAGE_FAILED'); return rows.map(row => this.decode(row, validateRoom)!); }
    prepares(): PrepareRecord[] { const rows = this.db.prepare('SELECT body FROM prepares LIMIT 257').all(); requireValue(rows.length <= 256, 'STORAGE_FAILED'); return rows.map(row => this.decode(row, validatePrepare)!); }
    ends(): EndRecord[] { const rows = this.db.prepare('SELECT body FROM ends LIMIT 257').all(); requireValue(rows.length <= 256, 'STORAGE_FAILED'); return rows.map(row => this.decode(row, validateEnd)!); }
    putRoom(room: RoomRecord): void { requireValue(this.active, 'STORAGE_FAILED'); validateRoom(room); this.db.prepare('INSERT INTO rooms VALUES (?,?) ON CONFLICT(roomId) DO UPDATE SET body=excluded.body').run(room.roomId, JSON.stringify(room)); }
    putPrepare(record: PrepareRecord): void { requireValue(this.active, 'STORAGE_FAILED'); validatePrepare(record); this.db.prepare('INSERT INTO prepares VALUES (?,?) ON CONFLICT(requestId) DO UPDATE SET body=excluded.body').run(record.requestId, JSON.stringify(record)); }
    putEnd(record: EndRecord): void { requireValue(this.active, 'STORAGE_FAILED'); validateEnd(record); this.db.prepare('INSERT INTO ends VALUES (?,?) ON CONFLICT(roomId) DO UPDATE SET body=excluded.body').run(record.roomId, JSON.stringify(record)); }
    deleteRoom(id: string): void { requireValue(this.active, 'STORAGE_FAILED'); this.db.prepare('DELETE FROM rooms WHERE roomId=?').run(id); }
    deletePrepare(id: string): void { requireValue(this.active, 'STORAGE_FAILED'); this.db.prepare('DELETE FROM prepares WHERE requestId=?').run(id); }
    deleteEnd(id: string): void { requireValue(this.active, 'STORAGE_FAILED'); this.db.prepare('DELETE FROM ends WHERE roomId=?').run(id); }
    close(): void { this.db.close(); }
}
