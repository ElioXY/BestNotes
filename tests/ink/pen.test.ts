import test from 'node:test';
import assert from 'node:assert/strict';
import { lineDashPattern, penWidthFactor, stabilizePoint } from '../../src/ink/pen.ts';

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test('ballpoint draws a uniform width and zero sensitivity disables pressure', () => {
  close(penWidthFactor('ballpoint', 0.1, 1), 1);
  close(penWidthFactor('ballpoint', 1, 1), 1);
  close(penWidthFactor('fountain', 1, 0), 1);
  close(penWidthFactor('brush', 0.1, 0), 1);
});

test('fountain pen stays within 40%..100% and brush has a wider expressive range', () => {
  close(penWidthFactor('fountain', 1, 1), 1);
  close(penWidthFactor('fountain', 0.15, 1), 0.49);
  close(penWidthFactor('fountain', 1, 0.5), 1);
  close(penWidthFactor('fountain', 0.15, 0.5), 0.745);
  assert.ok(penWidthFactor('brush', 1, 1) > 1);
  assert.ok(penWidthFactor('brush', 0.1, 1) < penWidthFactor('fountain', 0.1, 1));
  // Legacy strokes without a style behave as a fountain pen at full sensitivity.
  close(penWidthFactor(undefined, 0.5, undefined), penWidthFactor('fountain', 0.5, 1));
});

test('line patterns exist only for dashed and dotted strokes', () => {
  assert.equal(lineDashPattern('solid', 3), null);
  assert.equal(lineDashPattern(undefined, 3), null);
  const dashed = lineDashPattern('dashed', 3);
  assert.ok(dashed && dashed.length === 2 && dashed[0] > 0 && dashed[1] > 0);
  const dotted = lineDashPattern('dotted', 3);
  assert.ok(dotted && dotted.length === 2 && dotted[0] < 0.1 && dotted[1] > 0);
});

test('stabilization smooths small jitter and catches up on fast movement', () => {
  assert.deepEqual(stabilizePoint({ x: 0, y: 0 }, { x: 10, y: 4 }, 0), { x: 10, y: 4 });
  const slow = stabilizePoint({ x: 0, y: 0 }, { x: 10, y: 0 }, 0.8);
  assert.ok(slow.x > 0 && slow.x < 10);
  const faster = stabilizePoint({ x: 0, y: 0 }, { x: 10, y: 0 }, 0.2);
  assert.ok(faster.x > slow.x);
  const catchUp = stabilizePoint({ x: 0, y: 0 }, { x: 100, y: 0 }, 0.8);
  assert.ok(catchUp.x > slow.x * 5);
});
