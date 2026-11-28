import { RuntimeRouter, type LocalContext } from './runtime-router.js';
import type { CoordinatorCommand, CoordinatorState, RuntimeMessage } from '../protocol/model.js';
import { StatusDeadline, systemClock } from '../protocol/clock.js';
import { OffscreenOwner } from './offscreen-owner.js';
export class CoordinatorLink {
  private readonly owner: OffscreenOwner;
  readonly proof = new StatusDeadline();
  state: CoordinatorState | null = null;
  constructor(private readonly router: RuntimeRouter) { this.owner = new OffscreenOwner(() => router.contexts.some(c => c.kind === 'offscreen')); }
  async command(source: LocalContext, message: RuntimeMessage, command: CoordinatorCommand) {
    await this.owner.ensure(); const issuedAt = systemClock.now();
    const outcome = await this.router.command(source, message, command);
    if (command.type === 'view.read' && outcome.ok && 'status' in outcome.result && 'canvas' in outcome.result) {
      const state = outcome.result as CoordinatorState; this.proof.acceptCorrelated(issuedAt, state.status.proofExpiresInMs);
      this.state = state;
    }
    return outcome;
  }
  event(state: CoordinatorState): void {
    if (state.status.state !== 'connected' || state.status.proofExpiresInMs === 0) this.proof.invalidate();
    this.state = state;
  }
  disconnected(): void { this.proof.invalidate(); this.state = null; }
}
