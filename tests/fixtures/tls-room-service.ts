import { Store } from '../../server/src/store.js';
import { Grants, randomId, randomToken, tokenHash } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { createServiceListener } from '../../server/src/main.js';
import { serviceFiles } from './service.js';
import { ProtocolClient } from './protocol-client.js';
import path from 'node:path';
const extensionId = 'a'.repeat(32);
export async function tlsRoomService() {
    const files = await serviceFiles(), store = new Store(path.join(files.state, 'rooms.sqlite')), grants = new Grants(new Uint8Array(32).fill(9)), service = new RoomService(store, grants);
    const config = { origin: 'https://support.fluffyvas.dev', certificateFile: files.cert, privateKeyFile: files.key, stateDirectory: files.state, grantKeyFile: files.grant, allowedExtensionIds: new Set([extensionId]) };
    const { server, endpoint } = createServiceListener(config, service);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string')
        throw new Error('FIXTURE_LISTEN_FAILED');
    const url = `wss://127.0.0.1:${address.port}/v2/socket`, options = { ca: files.tls.cert, origin: `chrome-extension://${extensionId}` };
    const clients: ProtocolClient[] = [];
    return { store, service, async connect(roomId: string | null, control = false) { const client = await ProtocolClient.connect(url, options, roomId, control); clients.push(client); return client; },
        async close() { for (const client of clients)
            client.close(); service.close(); endpoint.close(); await new Promise<void>(resolve => server.close(() => resolve())); store.close(); grants.close(); await files.cleanup(); } };
}
