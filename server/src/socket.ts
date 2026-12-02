import { WebSocketServer, WebSocket } from 'ws';
import type { ServerOptions, RawData } from 'ws';
import type { Server } from 'node:http';
import type { ClientFrame, ServerFrame } from '../../shared/service-schemas.js';
import { validateClientFrame, validateServerFrame } from '../../shared/service-schemas.js';
import { parseJson, ServiceFault, requireValue } from '../../shared/primitives.js';
import type { ErrorCode } from '../../shared/primitives.js';
import { hashArray, sortedJson } from '../../shared/canonical.js';
import { MessageWindow } from '../../shared/window.js';
import { OpeningLimits, Bucket, LIMITS } from './limits.js';
import { randomId } from './grants.js';
export interface SocketHooks {
    frame(peer: Peer, frame: ClientFrame): undefined;
    closed(peer: Peer): undefined;
    failed(peer: Peer, code: ErrorCode): undefined;
}
export const TRANSPORT_OPTIONS: ServerOptions & {
    maxPendingAutoPongs: 8;
} = {
    noServer: true, maxPayload: 16384, perMessageDeflate: false, skipUTF8Validation: false, maxFragments: 16, maxBufferedChunks: 32, maxPendingAutoPongs: 8,
};
export class Peer {
    readonly id = randomId();
    readonly window = new MessageWindow();
    roomId: string | null = null;
    memberId: string | null = null;
    attempt: number | null = null;
    authenticated = false;
    closed = false;
    private failing = false;
    pressured = false;
    private terminal = false;
    private highestSent = 0;
    private readonly messages = new Bucket(100, 200);
    private readonly output: {
        text: string;
        bytes: number;
        messageNo: number;
    }[] = [];
    private outputBytes = 0;
    private progressAt = performance.now();
    private previousBuffered = 0;
    private closeTimer: ReturnType<typeof setTimeout> | null = null;
    private flushTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly authTimer: ReturnType<typeof setTimeout>;
    constructor(readonly socket: WebSocket, readonly control: boolean, private readonly hooks: SocketHooks, private readonly globalMessages: Bucket, private readonly onAuthenticate: () => void, private readonly admitInvitation: () => boolean = () => true) {
        this.authTimer = setTimeout(() => this.fail('TIMEOUT'), 5000);
        socket.on('message', (bytes, isBinary) => this.receive(bytes, isBinary));
        socket.on('error', error => {
            const code = (error as {
                code?: string;
            }).code;
            this.fail(code?.startsWith('WS_ERR_') ? 'PROTOCOL_VIOLATION' : 'SERVICE_UNAVAILABLE');
        });
        socket.on('close', () => this.close());
    }
    bind(memberId: string | null = null, attempt: number | null = null): void {
        if (!this.authenticated) {
            this.authenticated = true;
            clearTimeout(this.authTimer);
            this.onAuthenticate();
        }
        this.memberId = memberId;
        this.attempt = attempt;
    }
    private receive(bytes: RawData, isBinary: boolean): void {
        if (this.closed || this.failing || this.socket.readyState !== WebSocket.OPEN)
            return;
        try {
            requireValue(!isBinary, 'PROTOCOL_VIOLATION');
            requireValue(this.messages.take() && this.globalMessages.take(), 'RATE_LIMITED');
            const buffer = Array.isArray(bytes) ? Buffer.concat(bytes) : Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
            const frame = validateClientFrame(parseJson(buffer.toString('utf8')));
            const disposition = this.window.admit(frame.messageNo, hashArray([2, 'frame', sortedJson(frame)]), 'session', this.control);
            if (disposition === 'duplicate') {
                const reply = this.window.cached(frame.messageNo);
                if (reply)
                    this.enqueue(reply as ServerFrame);
                return;
            }
            if (disposition === 'old')
                return;
            if (frame.messageNo === 1) {
                requireValue(frame.connectionId === null && ['create.prepare', 'create.commit', 'room.join', 'room.resume', 'room.end'].includes(frame.type), 'PROTOCOL_VIOLATION');
                requireValue(this.control ? frame.type === 'room.end' : frame.type !== 'room.end', 'PROTOCOL_VIOLATION');
                this.roomId = frame.roomId;
                if ((frame.type === 'create.prepare' || frame.type === 'room.join') && !this.admitInvitation()) {
                    this.error(frame, 'RATE_LIMITED');
                    this.end();
                    return;
                }
            }
            else
                requireValue(frame.connectionId === this.id && frame.roomId === this.roomId && this.authenticated, 'PROTOCOL_VIOLATION');
            this.hooks.frame(this, frame);
        }
        catch (error) {
            this.fail(error instanceof ServiceFault ? (error.code === 'INVALID_INPUT' ? 'PROTOCOL_VIOLATION' : error.code) : 'STORAGE_FAILED');
        }
    }
    send<T extends ServerFrame['type']>(type: T, payload: Extract<ServerFrame, {
        type: T;
    }>['payload'], replyTo: number | null = null): void {
        if (this.closed || this.failing || this.socket.readyState !== WebSocket.OPEN || (this.terminal && type !== 'room.ended'))
            return;
        let frame = validateServerFrame({ v: 2, type, roomId: this.roomId, connectionId: this.id, messageNo: this.window.nextSend(), replyTo, payload });
        if (replyTo !== null) {
            const text = JSON.stringify(frame);
            if (!this.window.finish(replyTo, frame, Buffer.byteLength(text)))
                frame = validateServerFrame({ ...frame, type: 'error', payload: { code: 'ATTEMPT_SUPERSEDED' } });
        }
        this.enqueue(frame);
    }
    error(request: ClientFrame, code: ErrorCode): void {
        if (this.window.isPending(request.messageNo))
            this.send('error', { code }, request.messageNo);
    }
    private enqueue(frame: ServerFrame): void {
        if (this.closed || this.failing)
            return;
        const text = JSON.stringify(frame), bytes = Buffer.byteLength(text);
        if (this.output.length >= LIMITS.queueCount || this.outputBytes + bytes > LIMITS.queueBytes) {
            this.fail('SERVICE_UNAVAILABLE');
            return;
        }
        this.output.push({ text, bytes, messageNo: frame.messageNo });
        this.outputBytes += bytes;
        this.flush();
    }
    private flush(): void {
        if (this.closed)
            return;
        const buffered = this.socket.bufferedAmount, now = performance.now();
        if (this.terminal && buffered >= LIMITS.queueBytes) {
            this.close();
            return;
        }
        if (buffered < this.previousBuffered)
            this.progressAt = now;
        this.previousBuffered = buffered;
        if (buffered < LIMITS.resumeBytes) {
            this.pressured = false;
            this.progressAt = now;
        }
        if (buffered >= LIMITS.pauseBytes)
            this.pressured = true;
        while (this.output.length && this.socket.readyState === WebSocket.OPEN && (this.terminal || this.socket.bufferedAmount < LIMITS.pauseBytes)) {
            const next = this.output.shift()!;
            this.outputBytes -= next.bytes;
            this.highestSent = Math.max(this.highestSent, next.messageNo);
            this.socket.send(next.text, { binary: false, compress: false }, error => {
                if (error)
                    this.fail('SERVICE_UNAVAILABLE');
                else
                    this.progressAt = performance.now();
            });
        }
        if (this.socket.bufferedAmount >= LIMITS.pauseBytes)
            this.pressured = true;
        if (this.pressured && now - this.progressAt >= LIMITS.stallMs) {
            this.fail('SERVICE_UNAVAILABLE');
            return;
        }
        if ((this.output.length || this.pressured) && this.flushTimer === null)
            this.flushTimer = setTimeout(() => { this.flushTimer = null; this.flush(); }, 25);
    }
    fail(code: ErrorCode): void {
        if (this.closed || this.failing)
            return;
        // Hooks invalidate presence and notify this room synchronously. Fence output
        // first so the failing peer cannot recursively overflow its own full queue.
        this.failing = true;
        try {
            this.hooks.failed(this, code);
        }
        catch { }
        finally {
            this.close();
        }
    }
    clearSession(): void {
        this.window.clear('session');
        this.terminal = true;
        this.outputBytes = 0;
        for (const queued of this.output.splice(0)) {
            // Previously transmitted duplicates consume no new number and can be dropped.
            if (queued.messageNo <= this.highestSent)
                continue;
            const frame = validateServerFrame(JSON.parse(queued.text) as unknown);
            queued.text = JSON.stringify(validateServerFrame({ ...frame, type: 'room.ended', replyTo: null, payload: { outcome: 'deleted' } }));
            queued.bytes = Buffer.byteLength(queued.text);
            this.output.push(queued);
            this.outputBytes += queued.bytes;
        }
        // Fixed terminal frames replace queued content and fit the existing absolute cap.
        this.flush();
    }
    end(): void {
        if (this.closed || this.closeTimer)
            return;
        this.socket.close(1000);
        this.closeTimer = setTimeout(() => this.close(), 5000);
    }
    close(): void {
        if (this.closed)
            return;
        this.closed = true;
        clearTimeout(this.authTimer);
        if (this.closeTimer)
            clearTimeout(this.closeTimer);
        if (this.flushTimer)
            clearTimeout(this.flushTimer);
        this.output.length = 0;
        this.outputBytes = 0;
        this.window.close();
        this.socket.terminate();
        try {
            this.hooks.closed(this);
        }
        catch { }
    }
}
export class Endpoint {
    private readonly wss: WebSocketServer;
    private readonly peers = new Set<Peer>();
    private readonly limits: OpeningLimits;
    private readonly messages: Bucket;
    private readonly controlMessages: Bucket;
    private readonly invitations: Bucket;
    private ordinary = 0;
    private controls = 0;
    private unauthenticated = 0;
    constructor(server: Server, extensionIds: ReadonlySet<string>, hooks: SocketHooks, now: () => number = () => performance.now()) {
        this.limits = new OpeningLimits(now);
        this.messages = new Bucket(500, 1000, now);
        this.controlMessages = new Bucket(8, 16, now);
        // Shared across sockets and sources; new connections cannot reset guessing limits.
        this.invitations = new Bucket(1, 16, now);
        this.wss = new WebSocketServer({ ...TRANSPORT_OPTIONS, handleProtocols: protocols => protocols.has('fluffyvas.v2.control') ? 'fluffyvas.v2.control' : protocols.has('fluffyvas.v2') ? 'fluffyvas.v2' : false });
        this.wss.on('error', () => { });
        server.on('upgrade', (req, socket, head) => {
            const origin = req.headers.origin, protocol = req.headers['sec-websocket-protocol'];
            const control = protocol === 'fluffyvas.v2.control';
            const validOrigin = typeof origin === 'string' && origin.startsWith('chrome-extension://') && extensionIds.has(origin.slice(19));
            const allowed = validOrigin && req.url === '/v2/socket' && (control || protocol === 'fluffyvas.v2') &&
                (control ? this.controls < 8 : this.ordinary < 32 && this.unauthenticated < 16) && this.limits.open(req.socket.remoteAddress ?? '', control);
            if (!allowed) {
                socket.destroy();
                return;
            }
            if (control)
                this.controls++;
            else {
                this.ordinary++;
                this.unauthenticated++;
            }
            let upgraded = false;
            socket.once('close', () => {
                if (!upgraded) {
                    if (control)
                        this.controls--;
                    else {
                        this.ordinary--;
                        this.unauthenticated--;
                    }
                }
            });
            this.wss.handleUpgrade(req, socket, head, ws => {
                upgraded = true;
                let countedUnauth = !control;
                const peer = new Peer(ws, control, {
                    frame: (peer, frame) => hooks.frame(peer, frame), failed: (peer, code) => hooks.failed(peer, code),
                    closed: peer => {
                        this.peers.delete(peer);
                        if (control)
                            this.controls--;
                        else {
                            this.ordinary--;
                            if (countedUnauth)
                                this.unauthenticated--;
                        }
                        hooks.closed(peer);
                    },
                }, control ? this.controlMessages : this.messages, () => {
                    if (countedUnauth) {
                        countedUnauth = false;
                        this.unauthenticated--;
                    }
                }, () => this.invitations.take());
                this.peers.add(peer);
            });
        });
    }
    close(): void {
        for (const peer of this.peers)
            peer.close();
        this.wss.close();
    }
}
