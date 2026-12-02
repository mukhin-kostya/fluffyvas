export interface ServerConfig {
    protectedTls?: boolean;
    localTlsPort?: number;
    origin: string;
    certificateFile: string;
    privateKeyFile: string;
    stateDirectory: string;
    grantKeyFile: string;
    allowedExtensionIds: ReadonlySet<string>;
}
import path from 'node:path';
import { requireValue } from '../../shared/primitives.js';
export function validateConfig(env: Record<string, string | undefined>): ServerConfig {
    let url: URL;
    try {
        url = new URL(env.SERVICE_ORIGIN ?? '');
    }
    catch {
        throw new Error('CONFIG_INVALID');
    }
    requireValue(url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash && url.origin === env.SERVICE_ORIGIN);
    requireValue(!['example.com', 'example.org', 'example.net', 'localhost', '127.0.0.1'].some(name => url.hostname === name || url.hostname.endsWith(`.${name}`)) && !url.hostname.endsWith('.invalid') && !url.hostname.endsWith('.test'));
    const ids = (env.ALLOWED_EXTENSION_IDS ?? '').split(',');
    requireValue(ids.length >= 1 && ids.length <= 16 && new Set(ids).size === ids.length && ids.every(x => /^[a-p]{32}$/.test(x)));
    function file(name: string): string { const value = env[name]; requireValue(value && path.isAbsolute(value)); return value; }
    const port = env.LOCAL_TLS_PORT;
    if (port !== undefined)
        requireValue(/^[1-9][0-9]{3,4}$/.test(port) && Number(port) >= 1024 && Number(port) <= 65535);
    return { origin: url.origin, ...(port === undefined ? {} : { localTlsPort: Number(port) }), certificateFile: file('TLS_CERT_FILE'), privateKeyFile: file('TLS_KEY_FILE'), stateDirectory: file('STATE_DIRECTORY'), grantKeyFile: file('GRANT_KEY_FILE'), allowedExtensionIds: new Set(ids) };
}
