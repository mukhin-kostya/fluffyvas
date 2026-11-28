import { systemClock, type Clock } from '../protocol/clock.js';
import { LIMITS } from '../protocol/constants.js';
// One surviving-channel attempt; repeated loss signals never restart its budget.
export class ContinuityAttempt {
  private deadline = 0;
  constructor(private readonly clock: Clock = systemClock) {}
  get active(): boolean { return this.deadline > 0; }
  enter(unresolved: boolean): boolean {
    if (this.active || unresolved) return false;
    this.deadline = this.clock.now() + LIMITS.workMs; return true;
  }
  expired(): boolean { return this.active && this.clock.now() >= this.deadline; }
  complete(): void { this.deadline = 0; }
}
