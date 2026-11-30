import path from 'node:path';
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { createSecureContext } from 'node:tls';
import { X509Certificate } from 'node:crypto';
import type { Server } from 'node:https';
import type { ServerConfig } from './config.js';
import { requireValue, ServiceFault } from '../../shared/primitives.js';
export function protectedTlsPath(file: string): void {
    let directory = path.dirname(file);
    for (;;) {
        const s = lstatSync(directory);
        requireValue(s.uid === 0 && (s.isSymbolicLink() || s.isDirectory() && (s.mode & 0o022) === 0), 'SERVICE_UNAVAILABLE');
        const resolved = lstatSync(realpathSync(directory));
        requireValue(resolved.isDirectory() && resolved.uid === 0 && (resolved.mode & 0o022) === 0, 'SERVICE_UNAVAILABLE');
        const parent = path.dirname(directory); if (parent === directory) break; directory = parent;
    }
}
export function readTls(config: ServerConfig, now = Date.now()): {
    key: Buffer;
    cert: Buffer;
} {
    try {
        if (config.protectedTls) { protectedTlsPath(config.privateKeyFile); protectedTlsPath(config.certificateFile); }
        requireValue(path.dirname(config.privateKeyFile) === path.dirname(config.certificateFile));
        const directory = realpathSync(path.dirname(config.privateKeyFile));
        const privateKeyFile = path.join(directory, path.basename(config.privateKeyFile));
        const certificateFile = path.join(directory, path.basename(config.certificateFile));
        for (const file of [privateKeyFile, certificateFile]) {
            const stat = lstatSync(file);
            if (config.protectedTls) requireValue(stat.uid === 0 && (stat.mode & 0o777) === 0o640, 'SERVICE_UNAVAILABLE');
            requireValue(stat.isFile() && !stat.isSymbolicLink() && (stat.mode & 0o027) === 0, 'SERVICE_UNAVAILABLE');
        }
        const value = { key: readFileSync(privateKeyFile), cert: readFileSync(certificateFile) };
        const certificate = new X509Certificate(value.cert);
        const host = new URL(config.origin).hostname;
        requireValue(!!certificate.checkHost(host) && Date.parse(certificate.validFrom) <= now && now < Date.parse(certificate.validTo), 'SERVICE_UNAVAILABLE');
        createSecureContext({ ...value, minVersion: 'TLSv1.2' });
        return value;
    }
    catch {
        throw new ServiceFault('SERVICE_UNAVAILABLE');
    }
}
export function reloadTls(server: Server, config: ServerConfig, now = Date.now()): boolean {
    try {
        server.setSecureContext({ ...readTls(config, now), minVersion: 'TLSv1.2' });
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
