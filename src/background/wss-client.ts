import { validateClientFrame, validateServerFrame } from '../../shared/service-schemas.js';
import type { ClientFrame, ClientPayload, ServerFrame } from '../../shared/service-schemas.js';
import { requireValue, ServiceFault, parseJson, utf8Size } from '../../shared/primitives.js';
import type { ErrorCode } from '../../shared/primitives.js';
import { systemClock } from '../protocol/clock.js';
import { MessageWindow } from '../../shared/window.js';
import { hashArray, sortedJson } from '../../shared/canonical.js';
interface Pending {
    type: ClientFrame['type'];
    issuedAt: number;
    resolve: (r: {
        frame: ServerFrame;
        issuedAt: number;
    }) => void;
    reject: (e: Error) => void;
    timer: ReturnType<typeof setTimeout>;
}
export interface WssHooks {
    frame(frame: ServerFrame, request: {
        type: ClientFrame['type'];
        issuedAt: number;
    } | null): Promise<void>;
    closed(code: ErrorCode): void;
    closing?(): void;
}
const responses: Record<ClientFrame['type'], readonly ServerFrame['type'][]> = {
    'create.prepare': ['create.prepared'], 'create.commit': ['room.opened'], 'room.join': ['room.opened'], 'room.resume': ['room.opened'], 'room.end': ['room.ended'],
    'sync.request': ['room.snapshot'], 'sync.applied': ['ack'], 'presence.request': ['presence.result'], 'presence.answer': ['ack'], 'draw.propose': ['canvas.accepted', 'canvas.obsolete'],
};
export class WssClient {
    readonly socket: WebSocket;
    closed = false;
    connectionId: string | null = null;
    private readonly numbers = new MessageWindow();
    private readonly pending = new Map<number, Pending>();
    private queue: {
        text: string;
        bytes: number;
    }[] = [];
    private queuedBytes = 0;
    private paused = false;
    private stalledAt = 0;
    private inputFrames = 0;
    private inputBytes = 0;
    private processing: Promise<void> = Promise.resolve();
    private opened: Promise<void>;
    private openResolve!: () => void;
    private openReject!: (e: Error) => void;
    private readonly openingTimer: ReturnType<typeof setTimeout>;
    private readonly drainTimer: ReturnType<typeof setInterval>;
    constructor(url: string, readonly roomId: string | null, control: boolean, private readonly hooks: WssHooks, factory: (url: string, protocol: string) => WebSocket = (url, protocol) => new WebSocket(url, protocol), private readonly now: () => number = () => systemClock.now()) {
        this.opened = new Promise((resolve, reject) => { this.openResolve = resolve; this.openReject = reject; });
        void this.opened.catch(() => { });
        this.socket = factory(url, control ? 'fluffyvas.v2.control' : 'fluffyvas.v2');
        this.socket.binaryType = 'arraybuffer';
        this.openingTimer = setTimeout(() => this.close('SERVICE_UNAVAILABLE'), 5000);
        this.drainTimer = setInterval(() => this.drain(), 25);
        this.socket.onopen = () => {
            if (this.closed)
                return;
            clearTimeout(this.openingTimer);
            this.openResolve();
        };
        this.socket.onclose = () => { this.hooks.closing?.(); void this.processing.finally(() => this.close('SERVICE_UNAVAILABLE')); };
        this.socket.onerror = () => this.close('SERVICE_UNAVAILABLE');
        this.socket.onmessage = event => {
            if (this.closed)
                return;
            try {
                requireValue(typeof event.data === 'string', 'PROTOCOL_VIOLATION');
                const text = event.data, bytes = utf8Size(text, 16384);
                requireValue(this.inputFrames < 32 && this.inputBytes + bytes <= 524288, 'RATE_LIMITED');
                this.inputFrames++;
                this.inputBytes += bytes;
                this.processing = this.processing.then(async () => {
                    if (!this.closed) {
                        let frame: ServerFrame;
                        try {
                            frame = validateServerFrame(parseJson(text));
                        }
                        catch {
                            throw new ServiceFault('PROTOCOL_VIOLATION');
                        }
                        await this.receive(frame);
                    }
                }).catch(error => this.close(error instanceof ServiceFault ? error.code : 'PROTOCOL_VIOLATION')).finally(() => { this.inputFrames--; this.inputBytes -= bytes; });
            }
            catch (error) {
                this.close(error instanceof ServiceFault && error.code === 'RATE_LIMITED' ? error.code : 'PROTOCOL_VIOLATION');
            }
        };
    }
    get usable(): boolean { return !this.closed && this.socket.readyState === 1; }
    async request<T extends ClientFrame['type']>(type: T, payload: ClientPayload<T>, timeout = 30000): Promise<{
        frame: ServerFrame;
        issuedAt: number;
    }> {
        requireValue(!this.closed, 'SERVICE_UNAVAILABLE');
        await this.opened;
        requireValue(this.usable, 'SERVICE_UNAVAILABLE');
        requireValue(this.pending.size < (type === 'room.end' ? 16 : 15), 'RATE_LIMITED');
        const no = this.numbers.nextSendNo, frame = validateClientFrame({ v: 2, type, roomId: this.roomId, connectionId: this.connectionId, messageNo: no, replyTo: null, payload }), text = JSON.stringify(frame), bytes = utf8Size(text, 16384);
        requireValue(this.queue.length < 32 && this.queuedBytes + bytes <= 524288, 'RATE_LIMITED');
        let issuedAt: number;
        try {
            issuedAt = this.now();
            requireValue(Number.isFinite(issuedAt) && issuedAt >= 0, 'CLOCK_UNSAFE');
        }
        catch {
            this.close('CLOCK_UNSAFE');
            throw new ServiceFault('CLOCK_UNSAFE');
        }
        this.numbers.nextSend();
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => this.close('OUTCOME_UNKNOWN'), Math.min(30000, Math.max(1, timeout)));
            this.pending.set(no, { type, issuedAt, resolve, reject, timer });
            this.queue.push({ text, bytes });
            this.queuedBytes += bytes;
            this.drain();
        });
    }
    private async receive(frame: ServerFrame): Promise<void> {
        requireValue(frame.roomId === this.roomId && frame.connectionId !== null, 'PROTOCOL_VIOLATION');
        if (this.connectionId === null)
            this.connectionId = frame.connectionId;
        requireValue(frame.connectionId === this.connectionId, 'PROTOCOL_VIOLATION');
        if (this.numbers.admit(frame.messageNo, hashArray([2, 'frame', sortedJson(frame)]), 'session') !== 'new')
            return;
        const pending = frame.replyTo === null ? null : this.pending.get(frame.replyTo);
        if (frame.replyTo !== null) {
            requireValue(pending && (frame.type === 'error' || responses[pending.type].includes(frame.type)), 'PROTOCOL_VIOLATION');
            if (frame.type === 'ack')
                requireValue(frame.payload.requestType === pending.type, 'PROTOCOL_VIOLATION');
        }
        else
            requireValue(['room.snapshot', 'canvas.patch', 'canvas.confirmed', 'presence.challenge', 'room.state', 'room.ended'].includes(frame.type), 'PROTOCOL_VIOLATION');
        await this.hooks.frame(frame, pending ? { type: pending.type, issuedAt: pending.issuedAt } : null);
        if (this.closed)
            return;
        this.numbers.finish(frame.messageNo);
        if (pending) {
            this.pending.delete(frame.replyTo!);
            clearTimeout(pending.timer);
            if (frame.type === 'error')
                pending.reject(new ServiceFault(frame.payload.code));
            else
                pending.resolve({ frame, issuedAt: pending.issuedAt });
        }
    }
    private drain(): void {
        if (this.closed || this.socket.readyState !== 1)
            return;
        const buffered = this.socket.bufferedAmount;
        if (this.paused && buffered < 16384) {
            this.paused = false;
            this.stalledAt = 0;
        }
        if (buffered >= 65536) {
            if (!this.paused) {
                this.paused = true;
                this.stalledAt = performance.now();
            }
            if (performance.now() - this.stalledAt >= 2000)
                this.close('RATE_LIMITED');
            return;
        }
        if (this.paused)
            return;
        try {
            while (this.queue.length && this.socket.bufferedAmount < 65536) {
                const item = this.queue.shift()!;
                this.queuedBytes -= item.bytes;
                this.socket.send(item.text);
            }
        }
        catch {
            this.close('SERVICE_UNAVAILABLE');
        }
    }
    close(code: ErrorCode = 'OUTCOME_UNKNOWN'): void {
        if (this.closed)
            return;
        this.closed = true;
        clearTimeout(this.openingTimer);
        clearInterval(this.drainTimer);
        this.openReject(new ServiceFault(code));
        this.numbers.close();
        for (const p of this.pending.values()) {
            clearTimeout(p.timer);
            p.reject(new ServiceFault(code));
        }
        this.pending.clear();
        this.queue = [];
        this.queuedBytes = 0;
        try {
            this.socket.close(1000);
        }
        catch { }
        try {
            this.hooks.closed(code);
        }
        finally {
            this.hooks.frame = async () => { };
            this.hooks.closed = () => { };
            delete this.hooks.closing;
            this.socket.onopen = null;
            this.socket.onclose = null;
            this.socket.onmessage = null;
            this.socket.onerror = null;
        }
    }
}
