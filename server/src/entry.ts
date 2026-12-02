import { fstatSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { inspectConfig, readGrantKey } from './operations.js';
import { Store } from './store.js';
import { Grants } from './grants.js';
import { RoomService } from './room.js';
import { createServiceListener } from './main.js';
import { reloadTls } from './tls.js';
import { requireValue } from '../../shared/primitives.js';
const fatal = () => { process.stderr.write('SERVICE_FATAL\n'); process.exit(1); };
process.on('uncaughtException', fatal);
process.on('unhandledRejection', fatal);
// Supported launches hold the same inherited Linux flock for the entire process.
try {
    const config = inspectConfig(process.env);
    requireValue(process.env.FV_LOCK_FD === '9');
    const held = fstatSync(9), lock = lstatSync(path.join(config.stateDirectory, '.writer.lock'));
    requireValue(held.isFile() && held.dev === lock.dev && held.ino === lock.ino && !lock.isSymbolicLink() && lock.uid === process.getuid!() && (lock.mode & 0o777) === 0o600);
    const key = readGrantKey(config.grantKeyFile), grants = new Grants(key);
    key.fill(0);
    const store = new Store(path.join(config.stateDirectory, 'rooms.sqlite'));
    const service = new RoomService(store, grants); // Validation and purge precede bind.
    const { server, endpoint } = createServiceListener(config, service);
    let stopping = false, failed = false;
    const stop = () => {
        if (stopping)
            return;
        stopping = true;
        service.close();
        endpoint.close();
        server.close(() => { store.close(); grants.close(); process.exitCode = failed ? 1 : 0; });
        server.closeAllConnections();
        setTimeout(() => process.exit(1), 5000).unref();
    };
    process.once('SIGTERM', stop);
    process.once('SIGINT', stop);
    process.on('SIGHUP', () => { if (!stopping && !reloadTls(server, config))
        process.stderr.write('TLS_RELOAD_FAILED\n'); });
    server.on('error', () => { process.stderr.write('SERVICE_START_FAILED\n'); failed = true; stop(); });
    server.listen(config.localTlsPort ?? Number(new URL(config.origin).port || 443), config.localTlsPort === undefined ? '0.0.0.0' : '127.0.0.1', () => process.stdout.write('SERVICE_READY\n'));
}
catch {
    process.stderr.write('SERVICE_START_FAILED\n');
    process.exit(1);
}
