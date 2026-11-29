import { readFileSync, lstatSync } from 'node:fs';
import { createSecureContext } from 'node:tls';
import type { Server } from 'node:https';
import type { ServerConfig } from './config.js';
import { requireValue, ServiceFault } from '../../shared/primitives.js';
export function readTls(config: ServerConfig): {
    key: Buffer;
    cert: Buffer;
} {
    try {
        for (const file of [config.privateKeyFile, config.certificateFile]) {
            const stat = lstatSync(file);
            requireValue(stat.isFile() && !stat.isSymbolicLink() && (stat.mode & 0o027) === 0, 'SERVICE_UNAVAILABLE');
        }
        const value = { key: readFileSync(config.privateKeyFile), cert: readFileSync(config.certificateFile) };
        createSecureContext({ ...value, minVersion: 'TLSv1.2' });
        return value;
    }
    catch {
        throw new ServiceFault('SERVICE_UNAVAILABLE');
    }
}
export function reloadTls(server: Server, config: ServerConfig): boolean {
    try {
        server.setSecureContext({ ...readTls(config), minVersion: 'TLSv1.2' });
        return true;
    }
    catch {
        return false;
    }
}
import { createServer } from 'node:https';
export function createTlsServer(config: ServerConfig): Server {
    const server = createServer({ ...readTls(config), minVersion: 'TLSv1.2', handshakeTimeout: 5000,
        maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 5000, connectionsCheckingInterval: 1000 }, (_request, response) => {
        response.writeHead(404, { 'Connection': 'close', 'Content-Length': '0' });
        response.end();
    });
    server.maxHeadersCount = 32;
    server.maxConnections = 64;
    server.on('connection', socket => socket.setTimeout(5000, () => socket.destroy()));
    return server;
}
