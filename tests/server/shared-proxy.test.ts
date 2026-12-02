import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { createTlsServer } from '../../server/src/tls.js';
import { Endpoint } from '../../server/src/socket.js';
import { serviceFiles } from '../fixtures/service.js';
import { fixtureSocket, nextFrame } from '../fixtures/service-client.js';
import { validateServerFrame } from '../../shared/service-schemas.js';
const exec = promisify(execFile);

test('shared nginx preserves static HTTPS and redirects while proxying only verified TLS WebSockets', {skip: process.platform !== 'linux'}, async () => {
    const files = await serviceFiles(), id = 'a'.repeat(32), roomId = 'A'.repeat(22);
    const server = createTlsServer({origin: 'https://localhost', certificateFile: files.cert, privateKeyFile: files.key, stateDirectory: files.state, grantKeyFile: files.grant, allowedExtensionIds: new Set([id])});
    const endpoint = new Endpoint(server, new Set([id]), {frame(peer, frame) { peer.bind(roomId, 1); peer.send('error', {code: 'ROOM_UNAVAILABLE'}, frame.messageNo); }, closed() {}, failed() {}});
    let proxy: ChildProcess | null = null;
    async function freePort() {
        const probe = createServer(); await new Promise<void>(r => probe.listen(0, '127.0.0.1', r));
        const address = probe.address(); assert.ok(address && typeof address !== 'string');
        await new Promise<void>(r => probe.close(() => r())); return address.port;
    }
    async function stop() {
        const child = proxy; proxy = null;
        if (child && child.exitCode === null && child.signalCode === null) await new Promise<void>(resolve => { child.once('exit', () => resolve()); child.kill('SIGTERM'); });
    }
    try {
        await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
        const address = server.address(); assert.ok(address && typeof address !== 'string');
        const httpPort = await freePort(), httpsPort = await freePort(), root = path.join(files.directory, 'www');
        await mkdir(root); await writeFile(path.join(root, 'index.html'), 'synthetic existing notes');
        const config = path.join(files.directory, 'nginx.conf');
        const template = (await readFile('server/deploy/nginx-shared.conf.example', 'utf8'))
            .replaceAll('SERVICE_HOSTNAME', 'localhost').replaceAll('EXISTING_SITE_ROOT', root)
            .replaceAll('listen 80 default_server;', `listen 127.0.0.1:${httpPort} default_server;`).replace('    listen [::]:80 default_server;','')
            .replaceAll('listen 443 ssl default_server;', `listen 127.0.0.1:${httpsPort} ssl default_server;`).replace('    listen [::]:443 ssl default_server;','')
            .replaceAll('/etc/fluffyvas/tls/current/cert.pem', files.cert).replaceAll('/etc/fluffyvas/tls/current/key.pem', files.key)
            .replaceAll('/etc/ssl/certs/ca-certificates.crt', files.cert).replaceAll('127.0.0.1:8443', `127.0.0.1:${address.port}`);
        const prefix = `pid ${files.directory}/nginx.pid; error_log /dev/null crit; events { worker_connections 64; } http { client_body_temp_path ${files.directory}/body; proxy_temp_path ${files.directory}/proxy; fastcgi_temp_path ${files.directory}/fastcgi; uwsgi_temp_path ${files.directory}/uwsgi; scgi_temp_path ${files.directory}/scgi;\n`;
        const args = ['-p', files.directory + '/', '-c', config, '-g', 'daemon off; master_process off;'];
        async function start(text: string) {
            await writeFile(config, prefix + text + '\n}');
            await exec('nginx', ['-t', ...args]);
            proxy = spawn('nginx', args, {stdio: 'ignore'});
            const until = performance.now() + 2000;
            while (true) {
                try { await get(true, '/'); break; } catch { assert.ok(performance.now() < until); await new Promise(r => setTimeout(r, 20)); }
            }
        }
        function get(tls: boolean, route: string): Promise<{status: number; body: string; location: string | undefined}> {
            return new Promise((resolve, reject) => {
                const req = (tls ? httpsRequest : httpRequest)({hostname: '127.0.0.1', port: tls ? httpsPort : httpPort, path: route, ca: files.tls.cert, agent: false, timeout: 2000}, response => {
                    let body = ''; response.on('data', chunk => { body += String(chunk); }); response.on('end', () => resolve({status: response.statusCode!, body, location: response.headers.location}));
                }); req.on('timeout', () => req.destroy(new Error('PROXY_FIXTURE_TIMEOUT'))); req.on('error', reject); req.end();
            });
        }
        await start(template);
        const page = await get(true, '/'); assert.equal(page.status, 200); assert.equal(page.body, 'synthetic existing notes');
        const redirect = await get(false, '/chapter?q=1'); assert.equal(redirect.status, 308); assert.equal(redirect.location, 'https://localhost/chapter?q=1');
        const socket = await fixtureSocket(`wss://127.0.0.1:${httpsPort}/v2/socket`, {ca: files.tls.cert, origin: `chrome-extension://${id}`});
        socket.send(JSON.stringify({v: 2, type: 'room.resume', roomId, connectionId: null, messageNo: 1, replyTo: null, payload: {memberId: roomId, memberToken: 'A'.repeat(43), connectionAttempt: 1, retryConsent: false}}));
        assert.equal(validateServerFrame(await nextFrame(socket)).type, 'error'); socket.terminate();
        await stop();
        await start(template.replace('proxy_ssl_name localhost;', 'proxy_ssl_name wrong.invalid;'));
        assert.equal((await get(true, '/v2/socket')).status, 502);
        assert.equal((await get(true, '/')).body, 'synthetic existing notes');
    } finally {
        await stop(); endpoint.close(); await new Promise<void>(r => server.close(() => r())); await files.cleanup();
    }
});
