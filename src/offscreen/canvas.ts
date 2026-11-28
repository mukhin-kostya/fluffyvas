import type { Cells, CommittedSnapshot, Operation, PeerMessage, PeerPayloads, PeerType, PreparedSnapshot, RuntimeCell, Session, TransactionAck } from '../protocol/model.js';
import { systemClock, TokenBucket, type Clock } from '../protocol/clock.js';
import { DomainError } from '../protocol/errors.js';
import { validatePreparation } from '../protocol/follower.js';
import { classifyOperation, commitCandidate, matchesAck, prepareOperation, sameOperation, transactionAck, wireState } from '../protocol/sequencer.js';
import { requireValid } from '../protocol/validation.js';
import { StrokeQueue, type StrokeRequest } from './send-queue.js';
interface Hooks {
  current(): Session; ready(): boolean; backpressured(): boolean;
  reserve(cells: Cells): Promise<Operation>;
  persist(committed: CommittedSnapshot, prepared: PreparedSnapshot | null): Promise<void>;
  send<K extends PeerType>(type: K, payload: PeerPayloads[K]): number;
  changed(): void; failed(): void;
}
interface OwnerTransaction { prepared: PreparedSnapshot; prepareNo: number; commitNo: number | null }
interface GuestTransaction { prepared: PreparedSnapshot; preparedNo: number }
type Entry = { kind: 'local'; request: StrokeRequest } | { kind: 'guest'; operation: Operation };
const equalAck = (a: TransactionAck | null, b: TransactionAck) => !!a && a.refMessageNo === b.refMessageNo && a.revision === b.revision && a.hash === b.hash && a.operationId === b.operationId && a.operationDigest === b.operationDigest;

export class CanvasSession {
  private readonly strokes: StrokeQueue;
  private readonly remoteAdmission: TokenBucket;
  private readonly order: Entry[] = [];
  private owner: OwnerTransaction | null = null;
  private guest: GuestTransaction | null = null;
  private ownProposal: Operation | null = null;
  private ownProposalNo = 0;
  private guestProposal: Operation | null = null;
  private processing = false;
  private stopped = false;
  private progressAt = 0;
  private deadline: ReturnType<typeof setTimeout> | null = null;
  private lastCommit: TransactionAck | null = null;
  private lastFinalAck: TransactionAck | null = null;
  private lastPrepare: PeerPayloads['prepare'] | null = null;
  visible: CommittedSnapshot;
  constructor(private readonly hooks: Hooks, private readonly clock: Clock = systemClock) {
    this.visible = hooks.current().committed; this.strokes = new StrokeQueue(clock); this.remoteAdmission = new TokenBucket(256, 512, clock);
  }
  get pendingCells(): number { return this.strokes.pendingCells + (this.ownProposal?.cells.length ?? 0); }
  get unresolved(): boolean { return !!this.owner || !!this.guest || !!this.ownProposal || this.processing; }
  private touch(): void {
    this.progressAt = this.clock.now(); if (this.deadline) clearTimeout(this.deadline);
    this.deadline = setTimeout(() => { if (!this.stopped && this.stalled()) this.hooks.failed(); }, 2000);
  }
  stalled(): boolean { return this.unresolved && this.clock.now() >= this.progressAt + 2000; }
  private idle(): void { if (!this.unresolved && this.deadline) { clearTimeout(this.deadline); this.deadline = null; } }
  propose(cells: RuntimeCell[]): Promise<number> {
    if (this.stopped || !this.hooks.ready() || this.stalled()) throw new DomainError('STALE_ATTEMPT');
    if (this.hooks.backpressured() || this.pendingCells + cells.length > 512) throw new DomainError('BUSY');
    const added = this.strokes.push(cells); this.order.push({ kind: 'local', request: added.request });
    this.hooks.changed(); void this.pump(); return added.result;
  }
  private async pump(): Promise<void> {
    if (this.stopped || this.processing || this.owner || this.guest || this.ownProposal || !this.order.length) return;
    if (!this.hooks.ready() || this.hooks.backpressured()) return;
    const entry = this.order.shift()!; this.processing = true; this.touch();
    try {
      let operation: Operation;
      if (entry.kind === 'local') {
        operation = await this.hooks.reserve(entry.request.cells.map(cell => [cell.index, cell.color] as const));
        requireValid(!this.stopped && this.hooks.ready()); this.ownProposal = operation; this.strokes.take(entry.request);
      } else operation = entry.operation;
      if (this.hooks.current().role === 'owner') {
        const base = wireState(this.hooks.current().committed), prepared = await prepareOperation(this.hooks.current(), operation);
        requireValid(!this.stopped); this.owner = { prepared, prepareNo: 0, commitNo: null };
        await this.hooks.persist(this.hooks.current().committed, prepared); requireValid(!this.stopped);
        this.owner.prepareNo = this.hooks.send('prepare', { base, next: wireState(prepared), operation });
      } else { this.ownProposalNo = this.hooks.send('proposal', operation); }
      this.touch(); if (entry.kind === 'local') entry.request.resolve(operation.counter); this.hooks.changed();
    } catch (error) {
      if (entry.kind === 'local') entry.request.reject(error); this.stop(); this.hooks.failed();
    } finally { this.processing = false; this.idle(); }
  }
  async receive(frame: PeerMessage): Promise<void> {
    requireValid(!this.stopped); const session = this.hooks.current();
    switch (frame.type) {
      case 'proposal': {
        requireValid(session.role === 'owner' && frame.payload.actorId === session.guestParticipantId);
        const kind = await classifyOperation(session, frame.payload);
        if (kind === 'duplicate') return;
        if (kind === 'stale') { this.hooks.send('reject', { refMessageNo: frame.messageNo, code: 'STALE_OPERATION', operationId: frame.payload.operationId }); return; }
        if (!this.hooks.ready()) throw new DomainError('DIRECT_CONNECTION_FAILED');
        if (this.guestProposal) { requireValid(sameOperation(this.guestProposal, frame.payload)); return; }
        requireValid(this.remoteAdmission.consume(frame.payload.cells.length));
        this.guestProposal = frame.payload; this.order.push({ kind: 'guest', operation: frame.payload }); void this.pump(); return;
      }
      case 'prepare': {
        requireValid(session.role === 'guest');
        if (!this.guest && this.lastPrepare && JSON.stringify(this.lastPrepare) === JSON.stringify(frame.payload)) return;
        if (!this.guest && !this.hooks.ready()) throw new DomainError('DIRECT_CONNECTION_FAILED');
        const prepared = await validatePreparation(session, frame.payload, this.ownProposal);
        if (this.guest) { requireValid(sameOperation(this.guest.prepared.operation, prepared.operation) && this.guest.prepared.hash === prepared.hash); return; }
        await this.hooks.persist(session.committed, prepared); requireValid(!this.stopped);
        this.guest = { prepared, preparedNo: this.hooks.send('prepared', transactionAck(frame.messageNo, prepared)) };
        this.lastPrepare = structuredClone(frame.payload); this.touch(); this.hooks.changed(); return;
      }
      case 'prepared': {
        requireValid(session.role === 'owner' && this.owner && matchesAck(frame.payload, this.owner.prepareNo, this.owner.prepared));
        if (this.owner.commitNo !== null) return;
        const transaction = this.owner, committed = await commitCandidate(session, transaction.prepared);
        await this.hooks.persist(committed, null); requireValid(!this.stopped && this.owner === transaction);
        transaction.commitNo = this.hooks.send('commit', transactionAck(frame.messageNo, transaction.prepared));
        this.touch(); this.hooks.changed(); return;
      }
      case 'commit': {
        requireValid(session.role === 'guest');
        if (!this.guest) { requireValid(equalAck(this.lastCommit, frame.payload)); return; }
        requireValid(matchesAck(frame.payload, this.guest.preparedNo, this.guest.prepared));
        const transaction = this.guest, committed = await commitCandidate(session, transaction.prepared);
        await this.hooks.persist(committed, null); requireValid(!this.stopped && this.guest === transaction);
        this.hooks.send('commit_ack', transactionAck(frame.messageNo, transaction.prepared));
        this.visible = committed; this.lastCommit = structuredClone(frame.payload); this.guest = null;
        if (transaction.prepared.operation.actorId === session.guestParticipantId) this.ownProposal = null;
        this.progressAt = this.clock.now(); this.idle(); this.hooks.changed(); void this.pump(); return;
      }
      case 'commit_ack': {
        requireValid(session.role === 'owner');
        if (!this.owner) { requireValid(equalAck(this.lastFinalAck, frame.payload)); return; }
        requireValid(this.owner.commitNo !== null && matchesAck(frame.payload, this.owner.commitNo, this.owner.prepared));
        const operation = this.owner.prepared.operation;
        this.visible = session.committed; this.owner = null; this.lastFinalAck = structuredClone(frame.payload);
        if (operation.actorId === session.ownerParticipantId) this.ownProposal = null; else this.guestProposal = null;
        this.progressAt = this.clock.now(); this.idle(); this.hooks.changed(); void this.pump(); return;
      }
      case 'reject':
        requireValid(session.role === 'guest' && frame.payload.code === 'STALE_OPERATION' && this.ownProposal &&
          frame.payload.refMessageNo === this.ownProposalNo && frame.payload.operationId === this.ownProposal.operationId);
        throw new DomainError('STATE_MISMATCH');
      default: requireValid(false);
    }
  }
  tick(): void { if (this.stopped) return; if (this.stalled()) this.hooks.failed(); else void this.pump(); }
  discardUnsent(): boolean {
    const discarded = this.strokes.pendingCells > 0; this.strokes.clear();
    for (let i = this.order.length - 1; i >= 0; i--) if (this.order[i]!.kind === 'local') this.order.splice(i, 1);
    return discarded;
  }
  stop(): void {
    this.stopped = true; if (this.deadline) clearTimeout(this.deadline); this.deadline = null;
    this.strokes.clear(); this.order.length = 0; this.ownProposal = null; this.guestProposal = null;
  }
}
