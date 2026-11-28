import type { ProtocolEffect } from '../protocol/effects.js';
import type { Session, SessionStatus, CanvasOutput } from '../protocol/model.js';
import { LocalDatabase } from '../identity/database.js';
import { validatePeerMessage } from '../protocol/peer-validation.js';
import { validateCanvas, validateStatus } from '../protocol/runtime-validation.js';
import { DomainError } from '../protocol/errors.js';
import { sameState, committedSnapshot, applyCells } from '../protocol/grid.js';
import { operationDigest, snapshotDigest } from '../protocol/digests.js';
import { validateOperation } from '../protocol/peer-validation.js';
import { requireValid } from '../protocol/validation.js';
export interface EffectContext {
  current(): Session | null;
  active(): boolean;
  send(message: ReturnType<typeof validatePeerMessage>): Promise<void>;
  publish(canvas: CanvasOutput | null, status: SessionStatus | null): void;
  leave(): Promise<void>;
  close(error: Extract<ProtocolEffect, { type: 'protocol.close' }>['error']): void;
}
export class EffectRunner {
  constructor(private readonly database: LocalDatabase, private readonly context: EffectContext) {}
  async run(effects: readonly ProtocolEffect[]): Promise<void> {
    for (const effect of effects) {
      if (!this.context.active()) throw new DomainError('STALE_ATTEMPT');
      switch (effect.type) {
        case 'peer.send': {
          const current = this.context.current();
          if (!current || effect.message.sessionId !== current.sessionId || effect.message.generation !== current.lastAuthenticatedGeneration) throw new DomainError('STALE_ATTEMPT');
          await this.context.send(validatePeerMessage(effect.message)); break;
        }
        case 'session.persist': {
          const local = this.context.current(); if (!local) throw new DomainError('STALE_ATTEMPT');
          const committed = await committedSnapshot(local.sessionId, effect.committed, effect.committed.grid, effect.committed.lastOperations);
          const prepared = effect.prepared === null ? null : structuredClone(effect.prepared);
          if (prepared) {
            const operation = validateOperation(prepared.operation);
            const owner = operation.actorId === local.ownerParticipantId;
            requireValid(owner || operation.actorId === local.guestParticipantId);
            requireValid(prepared.baseRevision === committed.revision && prepared.baseHash === committed.hash &&
              prepared.revision === committed.revision + 1 &&
              prepared.ownerWatermark === (owner ? operation.counter : committed.ownerWatermark) &&
              prepared.guestWatermark === (owner ? committed.guestWatermark : operation.counter) &&
              operation.counter > (owner ? committed.ownerWatermark : committed.guestWatermark) &&
              await operationDigest(local.sessionId, operation) === operation.operationDigest);
            const calculated = applyCells(committed.grid, operation.cells);
            requireValid(calculated.length === prepared.grid.length && calculated.every((v, i) => v === prepared.grid[i]) &&
              await snapshotDigest(local.sessionId, prepared, calculated) === prepared.hash);
          }
          await this.database.atomic(draft => {
            const current = draft.session as Session | undefined;
            if (!this.context.active() || !current || current.sessionId !== local.sessionId ||
              !sameState(current.committed, local.committed)) throw new DomainError('STALE_ATTEMPT');
            draft.session = { ...current, committed, prepared };
          }); break;
        }
        case 'canvas.publish': {
          validateCanvas(effect.canvas);
          const local = this.context.current();
          requireValid(local && effect.canvas.value.sessionId === local.sessionId && effect.canvas.value.generation === local.lastAuthenticatedGeneration);
          this.context.publish(structuredClone(effect.canvas), null); break;
        }
        case 'status.publish': validateStatus(effect.status, true); this.context.publish(null, structuredClone(effect.status)); break;
        case 'session.leave': await this.context.leave(); break;
        case 'protocol.close': this.context.close(effect.error); return;
        default: { const impossible: never = effect; throw new Error(String(impossible)); }
      }
    }
  }
}
