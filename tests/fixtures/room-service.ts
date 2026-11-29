import { createServer } from 'node:http';
import { Endpoint } from '../../server/src/socket.js';
import { Store } from '../../server/src/store.js';
import { Grants } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { serviceFiles } from './service.js';
import path from 'node:path';
// Deliberately private plain-loopback fixture. Production always terminates native TLS.
export async function browserRoomService(extensionIds: ReadonlySet<string>) {
    const files = await serviceFiles(), store = new Store(path.join(files.state, 'rooms.sqlite')), grants = new Grants(new Uint8Array(32).fill(7)), service = new RoomService(store, grants), server = createServer((_q, r) => r.writeHead(404).end()), endpoint = new Endpoint(server, extensionIds, service);
    await new Promise<void>(resolve => server.listen(8787, '127.0.0.1', resolve));
    return { store, async close() { service.close(); endpoint.close(); await new Promise<void>(resolve => server.close(() => resolve())); store.close(); grants.close(); await files.cleanup(); } };
}
