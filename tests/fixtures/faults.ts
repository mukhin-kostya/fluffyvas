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
