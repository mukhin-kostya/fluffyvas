import type { WebSocket, ClientOptions } from 'ws';
import { fixtureSocket, nextFrame } from './service-client.js';
import { validateClientFrame, validateServerFrame } from '../../shared/service-schemas.js';
import type { ClientFrame, ClientPayload, ServerFrame, RoomView } from '../../shared/service-schemas.js';
import { requireValue, ServiceFault } from '../../shared/primitives.js';
import { applyCells } from '../../shared/grid.js';
import { operationHash } from '../../shared/canonical.js';
import { gridHash, hashArray, sortedJson } from '../../shared/canonical.js';
interface Pending {
    type: ClientFrame['type'];
    issuedAt: number;
    nonce: string | null;
    resolve: (value: ServerFrame) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
}
export class ProtocolClient {
    private connectionId: string | null = null;
    private next = 1;
    private received = 0;
    private readonly recent = new Map<number, string>();
    private readonly pending = new Map<number, Pending>();
    private heartbeat: ReturnType<typeof setInterval> | null = null;
    private proofUntil = 0;
    private active = false;
    private closed = false;
    private expectedMember: string | null = null;
    view: RoomView | null = null;
    pauseApplied=false;
    ended = false;
    lastError: string | null = null;
    private constructor(readonly socket: WebSocket, readonly roomId: string | null) { void this.pump(); }
    static async connect(url: string, options: ClientOptions, roomId: string | null, control = false): Promise<ProtocolClient> { return new ProtocolClient(await fixtureSocket(url, options, control), roomId); }
    get ready(): boolean { return !this.closed && !this.ended && performance.now() < this.proofUntil; }
    request<T extends ClientFrame['type']>(type: T, payload: ClientPayload<T>): Promise<ServerFrame> {
        if (this.closed)
            return Promise.reject(new Error('FIXTURE_CLOSED'));
        const no = this.next, frame = validateClientFrame({ v: 2, type, roomId: this.roomId, connectionId: this.connectionId, messageNo: no, replyTo: null, payload });
        this.next++;
        if (type === 'create.commit')
            this.expectedMember = (payload as ClientPayload<'create.commit'>).grant.memberId;
        if (type === 'room.join' || type === 'room.resume')
            this.expectedMember = (payload as ClientPayload<'room.join'>).memberId;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => { this.pending.delete(no); reject(new Error('FIXTURE_REQUEST_TIMEOUT')); }, 3000);
            this.pending.set(no, { type, resolve, reject, timer, issuedAt: performance.now(), nonce: type === 'presence.request' ? (payload as ClientPayload<'presence.request'>).nonce : null });
            this.socket.send(JSON.stringify(frame));
        });
    }
    private async pump(): Promise<void> {
        try {
            while (!this.closed) {
                const frame = validateServerFrame(await nextFrame(this.socket,10000));
                if (this.connectionId === null)
                    this.connectionId = frame.connectionId;
                requireValue(frame.connectionId === this.connectionId && frame.roomId === this.roomId);
                const digest = hashArray([2, 'frame', sortedJson(frame)]);
                if (frame.messageNo <= this.received) {
                    const prior = this.recent.get(frame.messageNo);
                    if (prior)
                        requireValue(prior === digest);
                    continue;
                }
                requireValue(frame.messageNo === this.received + 1);
                this.received = frame.messageNo;
                this.recent.set(frame.messageNo, digest);
                if (this.recent.size > 64)
                    this.recent.delete(this.recent.keys().next().value!);
                const pending = frame.replyTo === null ? null : this.pending.get(frame.replyTo);
                if (frame.type === 'room.opened') {
                    requireValue(frame.payload.memberId === this.expectedMember);
                    this.apply(frame.payload.view);
                }
                if (frame.type === 'room.snapshot') {
                    this.apply(frame.payload.view);
                    if (this.active&&!this.pauseApplied)
                        this.acknowledge();
                }
                if(frame.type==='canvas.patch'){
                    const v=this.view,p=frame.payload;requireValue(v&&this.roomId&&v.head.revision===p.base.revision&&v.head.hash===p.base.hash);
                    requireValue(p.operation.operationDigest===operationHash(this.roomId,p.memberId,p.operation.counter,p.operation.operationId,p.operation.cells));
                    const head=applyCells(this.roomId,v.head,p.operation.cells);requireValue(head.revision===p.head.revision&&head.hash===p.head.hash);
                    const receipt={...p.operation,revision:head.revision,hash:head.hash};this.view={...v,head,...(p.memberId===v.creatorId?{creatorReceipt:receipt}:{partnerReceipt:receipt})};if(this.active&&!this.pauseApplied)this.acknowledge();
                }
                if(frame.type==='canvas.confirmed'){
                    const v=this.view;requireValue(v&&this.roomId);let grid=v.confirmed;
                    for(const receipt of [v.creatorReceipt,v.partnerReceipt].filter((r):r is NonNullable<typeof r>=>r!==null&&r.cells!==null).sort((a,b)=>a.revision-b.revision)){
                        if(receipt.revision>frame.payload.checkpoint.revision)break;grid=applyCells(this.roomId,grid,receipt.cells!);requireValue(grid.hash===receipt.hash);receipt.cells=null;
                    }requireValue(grid.revision===frame.payload.checkpoint.revision&&grid.hash===frame.payload.checkpoint.hash);v.confirmed=grid;
                }
                if (frame.type === 'room.state' && frame.payload.state !== 'waiting') {
                    this.proofUntil = 0;
                    this.lastError = frame.payload.code;
                    if (this.active && frame.payload.code === null)
                        void this.request('sync.request', {}).catch(() => { });
                }
                if (frame.type === 'presence.challenge' && this.active && this.view) {
                    const pin = frame.payload.prefix;
                    const known = [this.view.head, this.view.confirmed];
                    if (known.some(c => c.revision === pin.revision && c.hash === pin.hash))
                        void this.request('presence.answer', { roundId: frame.payload.roundId, nonce: frame.payload.nonce, prefix: pin }).catch(() => { });
                }
                if (frame.type === 'presence.result') {
                    requireValue(pending?.type === 'presence.request' && pending.nonce === frame.payload.nonce);
                    this.proofUntil = frame.payload.ready ? pending.issuedAt + frame.payload.validForMs : 0;
                }
                if (frame.type === 'room.ended') {
                    this.ended = true;
                    this.proofUntil = 0;
                    this.view = null;
                }
                if (pending) {
                    this.pending.delete(frame.replyTo!);
                    clearTimeout(pending.timer);
                    if (frame.type === 'error') {
                        this.lastError = frame.payload.code;
                        pending.reject(new ServiceFault(frame.payload.code));
                    }
                    else
                        pending.resolve(frame);
                }
            }
        }
        catch {
            this.close();
        }
    }
    private apply(view: RoomView): void {
        requireValue(this.roomId !== null && view.head.hash === gridHash(this.roomId, view.head.revision, view.head.pixels) && view.confirmed.hash === gridHash(this.roomId, view.confirmed.revision, view.confirmed.pixels));
        this.view = view;
    }
    flushApplied():void{this.pauseApplied=false;this.acknowledge();}
    private acknowledge(): void { if (this.view)
        void this.request('sync.applied', { checkpoint: { revision: this.view.head.revision, hash: this.view.head.hash } }).catch(() => { }); }
    async activate(): Promise<void> {
        requireValue(this.view);
        this.active = true;
        await this.request('sync.applied', { checkpoint: { revision: this.view.head.revision, hash: this.view.head.hash } });
        this.askProof();
        if (!this.heartbeat)
            this.heartbeat = setInterval(() => this.askProof(), 2000);
    }
    private askProof(): void {
        if (this.closed || this.ended || [...this.pending.values()].some(p => p.type === 'presence.request'))
            return;
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        const nonce = Buffer.from(bytes).toString('base64url');
        void this.request('presence.request', { nonce }).catch(() => { });
    }
    async waitReady(): Promise<void> { const end = performance.now() + 15000; while (!this.ready) {
        if (performance.now() > end)
            throw new Error('FIXTURE_NOT_READY');
        await new Promise(resolve => setTimeout(resolve, 10));
    } }
    close(): void {
        if (this.closed)
            return;
        this.closed = true;
        this.proofUntil = 0;
        if (this.heartbeat)
            clearInterval(this.heartbeat);
        for (const pending of this.pending.values()) {
            clearTimeout(pending.timer);
            pending.reject(new Error('FIXTURE_CLOSED'));
        }
        this.pending.clear();
        this.socket.terminate();
    }
}
