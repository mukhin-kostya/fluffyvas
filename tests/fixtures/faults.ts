// Deterministic development seams. Never import this module from src/.
export class ManualClock {
  private elapsed = 0;
  private wall = Date.UTC(2026, 0, 1);
  now = (): number => this.elapsed;
  wallNow = (): number => this.wall;
  advance(milliseconds: number): void {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) throw new Error('Invalid elapsed time');
    this.elapsed += milliseconds;
    this.wall += milliseconds;
  }
  shiftWall(milliseconds: number): void { this.wall += milliseconds; }
}

export type FaultStage = 'before-write' | 'before-commit' | 'send';
export class FaultSwitch {
  private failures = new Set<FaultStage>();
  failOnce(stage: FaultStage): void { this.failures.add(stage); }
  check(stage: FaultStage): void {
    if (this.failures.delete(stage)) throw new Error('Injected failure: ' + stage);
  }
}

export class ControlledWire {
  held = false;
  dropNext = false;
  readonly faults = new FaultSwitch();
  private pending: string[] = [];
  private receiver: (frame: string) => void = () => {};
  connect(receiver: (frame: string) => void): void { this.receiver = receiver; }
  send(frame: string): void {
    this.faults.check('send');
    if (this.dropNext) { this.dropNext = false; return; }
    if (!this.held) { this.receiver(frame); return; }
    if (this.pending.length >= 32) throw new Error('Test wire queue full');
    this.pending.push(frame);
  }
  flush(): void {
    const frames = this.pending;
    this.pending = [];
    for (const frame of frames) this.receiver(frame);
  }
  close(): void { this.pending = []; }
}
