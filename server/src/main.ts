import type { ServerConfig } from './config.js';
import { createTlsServer } from './tls.js';
import { Endpoint } from './socket.js';
import type { SocketHooks } from './socket.js';
export function createServiceListener(config: ServerConfig, hooks: SocketHooks) {
    const server = createTlsServer(config), endpoint = new Endpoint(server, config.allowedExtensionIds, hooks);
    return { server, endpoint };
}
// Port binding belongs to the entry point after durable room initialization.
