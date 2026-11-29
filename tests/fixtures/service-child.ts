import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Store } from '../../server/src/store.js';
import { Grants } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { Endpoint } from '../../server/src/socket.js';
import type { Peer } from '../../server/src/socket.js';
import type { ServerFrame } from '../../shared/service-schemas.js';
import { object, oneOf, requireValue } from '../../shared/primitives.js';
const state = process.env.FV_TEST_STATE!, ids = process.env.FV_TEST_IDS!.split(',');
requireValue(path.isAbsolute(state) && ids.every(id => /^[a-p]{32}$/.test(id)));
const store = new Store(path.join(state, 'rooms.sqlite')), grants = new Grants(readFileSync(process.env.FV_TEST_KEY!)), service = new RoomService(store, grants), server = createServer((_q, r) => r.writeHead(404).end());
const current = new Map<'creator' | 'partner', Peer>(), wrapped = new WeakSet<Peer>();
let cut: 'none' | 'patch' | 'opened' = 'none';
const endpoint = new Endpoint(server, new Set(ids), {
    frame(peer, frame) {
        if (!wrapped.has(peer)) {
            wrapped.add(peer);
            const send = peer.send.bind(peer);
            peer.send = new Proxy(send, { apply(target, _receiver, args) {
                    const type: unknown = args[0];
                    if (cut === 'patch' && type === 'canvas.patch' || cut === 'opened' && type === 'room.opened')
                        process.kill(process.pid, 'SIGKILL');
                    return Reflect.apply(target, peer, args);
                } });
        }
        service.frame(peer, frame);
        if (peer.memberId && peer.roomId) {
            const r = store.getRoom(peer.roomId);
            if (r)
                current.set(peer.memberId === r.creator.memberId ? 'creator' : 'partner', peer);
        }
    }, closed: peer => service.closed(peer), failed: (peer, code) => service.failed(peer, code),
});
const command = object({ type: oneOf(['drop-creator', 'drop-partner', 'cut-patch', 'cut-opened', 'summary', 'stop']) });
let stopping = false;
async function stop() { if (stopping)
    return; stopping = true; service.close(); endpoint.close(); await new Promise<void>(resolve => server.close(() => resolve())); store.close(); grants.close(); process.exit(0); }
process.on('message', value => {
    try {
        const { type } = command(value);
        if (type === 'drop-creator')
            current.get('creator')?.close();
        if (type === 'drop-partner')
            current.get('partner')?.close();
        if (type === 'cut-patch')
            cut = 'patch';
        if (type === 'cut-opened')
            cut = 'opened';
        if (type === 'summary') {
            const room = store.rooms()[0];
            process.send?.({ ok: true, rooms: store.rooms().length, revision: room?.head.revision ?? 0, confirmed: room?.confirmed.revision ?? 0, creatorCounter: room?.creator.lastCounter ?? 0, partnerCounter: room?.partner?.lastCounter ?? 0, creatorAttempt: room?.creator.lastAttempt ?? 0, partnerAttempt: room?.partner?.lastAttempt ?? 0, ready: room ? service.presence.ready(room.roomId) : false });
            return;
        }
        if (type === 'stop') {
            void stop();
            return;
        }
        process.send?.({ ok: true });
    }
    catch {
        process.send?.({ ok: false });
    }
});
process.on('SIGTERM', () => { void stop(); });
server.listen(8787, '127.0.0.1', () => process.send?.({ ready: true }));
