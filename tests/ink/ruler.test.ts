import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RULER_PX_PER_CM,
  RULER_PX_PER_IN,
  RULER_THICKNESS,
  clampRuler,
  defaultRuler,
  rulerAngleDegrees,
  rulerAxes,
  rulerContains,
  rulerEdgePoint,
  rulerNearestEdge,
  rulerPxPerUnit,
  snapRulerAngle,
} from '../../src/ink/ruler.ts';

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test('default ruler sits inside a portrait page and points along the page', () => {
  const r = defaultRuler(1240, 1754);
  close(r.x, 620);
  close(r.angle, 0);
  assert.ok(r.length <= 1240);
  assert.equal(r.thickness, RULER_THICKNESS);
  assert.equal(r.unit, 'cm');
  assert.ok(rulerContains(r, { x: r.x, y: r.y }));
});

test('ruler body and marked top edge follow its rotation', () => {
  const r = { x: 500, y: 400, angle: Math.PI / 2, length: 600, thickness: 100 };
  // Rotated 90° clockwise: the marked top edge turns to the right side of the center.
  const axes = rulerAxes(r);
  close(axes.ux, 0, 1e-9);
  close(axes.uy, 1, 1e-9);
  close(axes.nx, 1, 1e-9);
  close(axes.ny, 0, 1e-9);
  assert.equal(rulerContains(r, { x: 550, y: 400 }), true);
  assert.equal(rulerContains(r, { x: 440, y: 400 }), false);
  assert.equal(rulerContains(r, { x: 500, y: 600 }), true);
  assert.equal(rulerContains(r, { x: 500, y: 800 }), false);
  assert.equal(rulerContains(r, { x: 500, y: 50 }), false);

  const edge = rulerEdgePoint(r, { x: 520, y: 300 });
  close(edge.x, 550, 1e-9);
  close(edge.y, 300, 1e-9);
});

test('projection onto the top edge stays straight for a horizontal ruler', () => {
  const r = { x: 620, y: 400, angle: 0, length: 800, thickness: 120 };
  const a = rulerEdgePoint(r, { x: 300, y: 360 });
  const b = rulerEdgePoint(r, { x: 900, y: 450 });
  close(a.x, 300);
  close(a.y, 340);
  close(b.x, 900);
  close(b.y, 340);
  close(a.y, b.y);
});

test('clampRuler keeps every corner inside the page, even when rotated', () => {
  for (const angle of [0, Math.PI / 4, Math.PI / 2, 2.2]) {
    const r = clampRuler({ x: -500, y: 5000, angle, length: 860, thickness: 128 }, 1240, 1754);
    const { ux, uy, nx, ny } = rulerAxes(r);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const px = r.x + ux * (r.length / 2) * sx + nx * (r.thickness / 2) * sy;
        const py = r.y + uy * (r.length / 2) * sx + ny * (r.thickness / 2) * sy;
        assert.ok(px >= 0 && px <= 1240, `x=${px} for angle ${angle}`);
        assert.ok(py >= 0 && py <= 1754, `y=${py} for angle ${angle}`);
      }
    }
  }
});

test('snapRulerAngle settles close to 15° steps but leaves free angles alone', () => {
  close(snapRulerAngle(0.02), 0);
  close(snapRulerAngle(Math.PI / 2 - 0.01), Math.PI / 2);
  close(snapRulerAngle(0.4), 0.4);
});

test('every edge can guide a stroke and the projection stops at the ruler ends', () => {
  const r = { x: 500, y: 400, angle: 0, length: 600, thickness: 100, unit: 'cm' as const };
  assert.equal(rulerNearestEdge(r, { x: 500, y: 380 }), 'top');
  assert.equal(rulerNearestEdge(r, { x: 500, y: 430 }), 'bottom');
  const bottom = rulerEdgePoint(r, { x: 700, y: 450 }, 'bottom');
  close(bottom.x, 700, 1e-9);
  close(bottom.y, 450, 1e-9);
  // Points beyond either end stay on the ruler tip, like a stencil.
  const left = rulerEdgePoint(r, { x: 0, y: 380 }, 'top');
  close(left.x, 200, 1e-9);
  close(left.y, 350, 1e-9);
  const right = rulerEdgePoint(r, { x: 900, y: 380 }, 'top');
  close(right.x, 800, 1e-9);
  close(right.y, 350, 1e-9);
});

test('ruler orientation folds into 0..180 and tick scale matches A4 paper', () => {
  assert.equal(rulerAngleDegrees({ x: 0, y: 0, angle: 0, length: 1, thickness: 1 }), 0);
  assert.equal(rulerAngleDegrees({ x: 0, y: 0, angle: Math.PI / 2, length: 1, thickness: 1 }), 90);
  assert.equal(rulerAngleDegrees({ x: 0, y: 0, angle: -Math.PI / 4, length: 1, thickness: 1 }), 135);
  close(rulerPxPerUnit('cm'), RULER_PX_PER_CM);
  close(rulerPxPerUnit('in'), RULER_PX_PER_IN);
  close(RULER_PX_PER_IN / RULER_PX_PER_CM, 2.54, 1e-9);
  assert.equal(defaultRuler(1240, 1754, 'in').unit, 'in');
});
