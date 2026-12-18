import test from 'node:test';
import assert from 'node:assert/strict';
import { pointInPolygon, polygonSelect, segmentsIntersect } from '../../src/ink/selection.ts';
import type { InkStroke } from '../../src/types.ts';

const loop = [
  { x: 100, y: 100 },
  { x: 300, y: 100 },
  { x: 300, y: 300 },
  { x: 100, y: 300 },
];

const stroke = (id: string, points: { x: number; y: number }[]): InkStroke => ({
  id,
  tool: 'pen',
  color: '#000',
  width: 2,
  opacity: 1,
  points,
});

test('pointInPolygon detects points inside and outside a closed loop', () => {
  assert.equal(pointInPolygon({ x: 200, y: 200 }, loop), true);
  assert.equal(pointInPolygon({ x: 50, y: 200 }, loop), false);
  assert.equal(pointInPolygon({ x: 350, y: 350 }, loop), false);
});

test('segmentsIntersect handles crossing, touching and separate segments', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 10, y: 10 };
  assert.equal(segmentsIntersect(a, b, { x: 0, y: 10 }, { x: 10, y: 0 }), true);
  assert.equal(segmentsIntersect(a, b, { x: 10, y: 10 }, { x: 20, y: 20 }), true);
  assert.equal(segmentsIntersect(a, b, { x: 20, y: 0 }, { x: 30, y: 10 }), false);
  assert.equal(segmentsIntersect({ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 15, y: 5 }, { x: 15, y: 15 }), true);
});

test('lasso selects strokes fully inside or crossing the loop, and ignores outside strokes', () => {
  const strokes = [
    stroke('inside', [
      { x: 150, y: 150 },
      { x: 220, y: 200 },
    ]),
    stroke('crossing', [
      { x: 50, y: 200 },
      { x: 250, y: 200 },
    ]),
    stroke('outside', [
      { x: 400, y: 400 },
      { x: 500, y: 500 },
    ]),
    stroke('dot', [{ x: 250, y: 250 }]),
  ];
  const ids = polygonSelect(loop, strokes);
  assert.deepEqual(ids, ['inside', 'crossing', 'dot']);
  assert.deepEqual(polygonSelect(loop, [strokes[2]]), []);
  assert.deepEqual(polygonSelect([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], strokes), []);
});
