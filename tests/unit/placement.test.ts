import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placement, fromPixels, dragPosition } from '../../src/content/placement.js';
test('normalized placement clamps saved values and stays reachable across viewport sizes', () => {
  const full = placement({ x: 1, y: 1 }, { width: 1000, height: 800 });
  assert.deepEqual(full, { x: 708, y: 356, width: 292, height: 444, compact: false });
  assert.deepEqual(placement({ x: -3, y: 4 }, { width: 1000, height: 800 }), { ...full, x: 0 });
  const compact = placement({ x: 1, y: 1 }, { width: 240, height: 200 });
  assert.deepEqual(compact, { x: 0, y: 0, width: 240, height: 200, compact: true });
  for (const size of [{ width: 0, height: 0 }, { width: 280, height: 432 }, { width: 1200, height: 900 }]) {
    const value = placement({ x: NaN, y: Infinity }, size);
    assert.ok(Number.isFinite(value.x) && Number.isFinite(value.y) && value.x >= 0 && value.y >= 0);
    assert.ok(value.x + value.width <= size.width && value.y + value.height <= size.height);
  }
});
test('drag coordinates clamp in viewport space and collapsed axes preserve their local preference', () => {
  assert.deepEqual(fromPixels({ x: -5, y: 9999 }, { width: 1000, height: 800 }), { x: 0, y: 1 });
  assert.deepEqual(fromPixels({ x: 5, y: 5 }, { width: 200, height: 200 }, { x: .2, y: .8 }), { x: .2, y: .8 });
  const moved = dragPosition({ x: .5, y: .5 }, { x: 70.8, y: -35.6 }, { width: 1000, height: 800 });
  assert.ok(Math.abs(moved.x - .6) < 1e-12 && Math.abs(moved.y - .4) < 1e-12);
});
