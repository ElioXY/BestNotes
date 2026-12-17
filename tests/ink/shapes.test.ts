import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeShape } from '../../src/ink/shapes.ts';
import type { Point } from '../../src/types.ts';

const TAU = Math.PI * 2;

function roughSquare(cx: number, cy: number, side: number, jitter = 3) {
  const h = side / 2;
  const corners: Point[] = [
    { x: cx - h, y: cy - h },
    { x: cx + h, y: cy - h },
    { x: cx + h, y: cy + h },
    { x: cx - h, y: cy + h + 4 },
    { x: cx - h + 2, y: cy - h + 2 },
  ];
  const pts: Point[] = [];
  for (let c = 0; c < corners.length - 1; c++) {
    const a = corners[c];
    const b = corners[c + 1];
    for (let i = 0; i < 10; i++) {
      const t = i / 10;
      pts.push({
        x: a.x + (b.x - a.x) * t + (i % 3 === 0 ? jitter * 0.6 : 0),
        y: a.y + (b.y - a.y) * t - (i % 4 === 0 ? jitter * 0.5 : 0),
      });
    }
  }
  pts.push({ x: corners[0].x + 2, y: corners[0].y + 2 });
  return pts;
}

function roughCircle(cx: number, cy: number, r: number) {
  const pts: Point[] = [];
  for (let i = 0; i <= 44; i++) {
    const a = -Math.PI / 2 + (Math.PI * 2 * i) / 44;
    const wobble = 1 + Math.sin(i * 0.9) * 0.025;
    pts.push({ x: cx + Math.cos(a) * r * wobble, y: cy + Math.sin(a) * r * wobble });
  }
  return pts;
}

/** Hand-drawn stroke along a closed polygon: starts anywhere, leaves a small gap and wobbles. */
function sampleRing(vertices: Point[], count = 90, start = 0, gap = 0.02, jitter = 2.5): Point[] {
  const segs: number[] = [];
  let total = 0;
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push(l);
    total += l;
  }
  const pts: Point[] = [];
  for (let i = 0; i < count; i++) {
    const l = start * total + ((1 - gap) * total * i) / (count - 1);
    const d = ((l % total) + total) % total;
    let acc = 0;
    let seg = 0;
    while (seg < segs.length - 1 && acc + segs[seg] < d) {
      acc += segs[seg];
      seg++;
    }
    const t = segs[seg] > 0 ? (d - acc) / segs[seg] : 0;
    const a = vertices[seg];
    const b = vertices[(seg + 1) % vertices.length];
    pts.push({
      x: a.x + (b.x - a.x) * t + Math.sin(i * 1.7 + seg) * jitter + Math.sin(i * 0.57) * jitter * 0.4,
      y: a.y + (b.y - a.y) * t + Math.cos(i * 1.3 + seg) * jitter + Math.cos(i * 0.71) * jitter * 0.4,
    });
  }
  return pts;
}

function rotate(points: Point[], angleDeg: number, cx: number, cy: number): Point[] {
  const a = (angleDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return points.map((p) => ({
    x: cx + (p.x - cx) * c - (p.y - cy) * s,
    y: cy + (p.x - cx) * s + (p.y - cy) * c,
  }));
}

function regular(n: number, r: number, cx = 300, cy = 300, angleDeg = -90): Point[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (angleDeg * Math.PI) / 180 + (TAU * i) / n;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
}

function star(n: number, outer: number, inner: number, cx = 300, cy = 300, angleDeg = -90): Point[] {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = (angleDeg * Math.PI) / 180 + (Math.PI * i) / n;
    const r = i % 2 === 0 ? outer : inner;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
}

function heart(cx = 300, cy = 300, scale = 7.5): Point[] {
  return Array.from({ length: 72 }, (_, i) => {
    const t = (TAU * i) / 72;
    return {
      x: cx + 16 * Math.sin(t) ** 3 * scale,
      y: cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scale,
    };
  });
}

function widthHeight(points: Point[]) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

test('rough square snaps to a perfect square', () => {
  const shape = recognizeShape(roughSquare(400, 400, 200));
  assert.ok(shape);
  assert.equal(shape!.kind, 'square');
  const { w, h } = widthHeight(shape!.points);
  assert.ok(Math.abs(w - h) < 0.001, 'square has equal sides');
  assert.equal(shape!.points.length, 5);
});

test('wide rectangle snaps to a rectangle', () => {
  const corners: Point[] = [
    { x: 100, y: 100 },
    { x: 420, y: 106 },
    { x: 414, y: 300 },
    { x: 104, y: 294 },
    { x: 98, y: 104 },
  ];
  const pts: Point[] = [];
  for (let c = 0; c < corners.length - 1; c++) {
    for (let i = 0; i < 10; i++) {
      const t = i / 10;
      pts.push({ x: corners[c].x + (corners[c + 1].x - corners[c].x) * t, y: corners[c].y + (corners[c + 1].y - corners[c].y) * t });
    }
  }
  pts.push({ x: 101, y: 101 });
  const shape = recognizeShape(pts);
  assert.ok(shape);
  assert.equal(shape!.kind, 'rect');
  assert.equal(shape!.points.length, 5);
});

test('rotated squares and rectangles stay clean rectangles', () => {
  const square = sampleRing(rotate([{ x: 200, y: 200 }, { x: 400, y: 200 }, { x: 400, y: 400 }, { x: 200, y: 400 }], 30, 300, 300), 90, 0.15, 0.03, 3);
  const squareShape = recognizeShape(square);
  assert.equal(squareShape?.kind, 'square');
  assert.equal(squareShape?.points.length, 5);

  const rect = sampleRing(
    rotate([{ x: 120, y: 160 }, { x: 460, y: 160 }, { x: 460, y: 330 }, { x: 120, y: 330 }], 20, 290, 245),
    90,
    0.05,
    0.03,
    3,
  );
  assert.equal(recognizeShape(rect)?.kind, 'rect');
});

test('rough circle snaps to a perfect circle with equal radius', () => {
  const shape = recognizeShape(roughCircle(500, 500, 130));
  assert.ok(shape);
  assert.equal(shape!.kind, 'circle');
  for (const p of shape!.points) {
    const d = Math.hypot(p.x - 500, p.y - 500);
    assert.ok(Math.abs(d - 130) < 6, 'radius stays near 130');
  }
});

test('ellipse stays an ellipse, even when tilted', () => {
  const pts: Point[] = [];
  for (let i = 0; i <= 44; i++) {
    const a = -Math.PI / 2 + (Math.PI * 2 * i) / 44;
    pts.push({ x: 500 + Math.cos(a) * 180, y: 420 + Math.sin(a) * 95 });
  }
  assert.equal(recognizeShape(pts)?.kind, 'ellipse');

  const tilted: Point[] = Array.from({ length: 64 }, (_, i) => {
    const a = (TAU * i) / 64;
    return { x: 300 + Math.cos(a) * 180, y: 300 + Math.sin(a) * 95 };
  });
  const tiltedShape = recognizeShape(rotate(tilted, 25, 300, 300));
  assert.equal(tiltedShape?.kind, 'ellipse');
  assert.equal(tiltedShape?.points.length, 41);
});

test('triangle snaps to a clean triangle with three corners', () => {
  const shape = recognizeShape(sampleRing(rotate(regular(3, 120), 35, 300, 300), 110, 0.41, 0.04, 3.5));
  assert.equal(shape?.kind, 'triangle');
  assert.equal(shape?.points.length, 4);
  const first = shape!.points[0];
  const last = shape!.points[shape!.points.length - 1];
  assert.ok(Math.hypot(first.x - last.x, first.y - last.y) < 0.001, 'triangle is closed');
});

test('diamond, parallelogram and trapezoid are recognized', () => {
  const diamond = recognizeShape(sampleRing([{ x: 300, y: 160 }, { x: 390, y: 300 }, { x: 300, y: 440 }, { x: 210, y: 300 }], 80, 0.1, 0.02, 3));
  assert.equal(diamond?.kind, 'diamond');
  assert.equal(diamond?.points.length, 5);

  const parallelogram = recognizeShape(
    sampleRing([{ x: 110, y: 170 }, { x: 410, y: 170 }, { x: 480, y: 360 }, { x: 180, y: 360 }], 90, 0.1, 0.02, 3),
  );
  assert.equal(parallelogram?.kind, 'parallelogram');
  assert.equal(parallelogram?.points.length, 5);

  const trapezoid = recognizeShape(
    sampleRing([{ x: 180, y: 160 }, { x: 400, y: 160 }, { x: 470, y: 360 }, { x: 110, y: 360 }], 90, 0.2, 0.02, 3),
  );
  assert.equal(trapezoid?.kind, 'trapezoid');
  assert.equal(trapezoid?.points.length, 5);
});

test('pentagon, hexagon and octagon snap to clean polygons', () => {
  const pentagon = recognizeShape(sampleRing(regular(5, 120), 90, 0.1, 0.02, 2.5));
  assert.equal(pentagon?.kind, 'pentagon');
  assert.equal(pentagon?.points.length, 6);
  const sides = pentagon!.points.slice(0, -1).map((p, i, arr) => Math.hypot(arr[(i + 1) % arr.length].x - p.x, arr[(i + 1) % arr.length].y - p.y));
  assert.ok(Math.max(...sides) - Math.min(...sides) < 1, 'pentagon is regular');

  const hexagon = recognizeShape(sampleRing(rotate(regular(6, 120), 14, 300, 300), 100, 0.27, 0.03, 3));
  assert.equal(hexagon?.kind, 'hexagon');
  assert.equal(hexagon?.points.length, 7);

  const octagon = recognizeShape(sampleRing(regular(8, 120), 90, 0.1, 0.02, 3));
  assert.equal(octagon?.kind, 'octagon');
  assert.equal(octagon?.points.length, 9);
});

test('five-point stars and four-point sparkles snap with crisp tips', () => {
  const starShape = recognizeShape(sampleRing(star(5, 130, 55), 110, 0.02, 0.02, 2.5));
  assert.equal(starShape?.kind, 'star');
  assert.equal(starShape?.points.length, 11);

  const rotatedStar = recognizeShape(sampleRing(rotate(star(5, 130, 55), 20, 300, 300), 130, 0.19, 0.03, 4));
  assert.equal(rotatedStar?.kind, 'star');

  const sparkle = recognizeShape(sampleRing(star(4, 120, 42), 100, 0.03, 0.02, 2.5));
  assert.equal(sparkle?.kind, 'sparkle');
  assert.equal(sparkle?.points.length, 9);
});

test('hearts snap to a smooth closed heart', () => {
  const shape = recognizeShape(sampleRing(heart(300, 300, 7.5), 110, 0.0, 0.015, 2.5));
  assert.equal(shape?.kind, 'heart');
  assert.ok(shape!.points.length > 40, 'heart has a smooth outline');
  const first = shape!.points[0];
  const last = shape!.points[shape!.points.length - 1];
  assert.ok(Math.hypot(first.x - last.x, first.y - last.y) < 0.001, 'heart is closed');

  const tilted = recognizeShape(rotate(sampleRing(heart(300, 300, 7.5), 110, 0.12, 0.02, 3), 15, 300, 300));
  assert.equal(tilted?.kind, 'heart');
});

test('long straight strokes snap to a clean line', () => {
  const horizontal = Array.from({ length: 20 }, (_, i) => ({ x: 100 + i * 15, y: 200 + (i % 2) * 2 }));
  const line = recognizeShape(horizontal);
  assert.equal(line?.kind, 'line');
  assert.equal(line?.points.length, 2);

  const diagonal = Array.from({ length: 25 }, (_, i) => ({ x: 100 + i * 12, y: 120 + i * 8 + Math.sin(i) * 1.5 }));
  assert.equal(recognizeShape(diagonal)?.kind, 'line');
});

test('open curves, tiny marks and scribbles are not snapped', () => {
  const wavy = Array.from({ length: 30 }, (_, i) => ({ x: 100 + i * 10, y: 200 + Math.sin(i * 0.8) * 14 }));
  assert.equal(recognizeShape(wavy), null);

  const shortLine = Array.from({ length: 10 }, (_, i) => ({ x: 100 + i * 4, y: 100 + i }));
  assert.equal(recognizeShape(shortLine), null);

  const tiny = roughCircle(100, 100, 12);
  assert.equal(recognizeShape(tiny), null);

  // A wave that crosses itself is not a closed shape.
  const scribble: Point[] = Array.from({ length: 40 }, (_, i) => ({ x: 200 + i * 6, y: 200 + Math.sin(i) * 90 }));
  assert.equal(recognizeShape(scribble), null);

  // Open "C" and "S" strokes are letters, not shapes.
  const letterC: Point[] = Array.from({ length: 30 }, (_, i) => {
    const a = -Math.PI * 0.75 + (Math.PI * 1.5 * i) / 29;
    return { x: 300 + Math.cos(a) * 100, y: 300 + Math.sin(a) * 110 };
  });
  assert.equal(recognizeShape(letterC), null);
  const letterS: Point[] = Array.from({ length: 36 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 35;
    return { x: 300 + Math.sin(t) * 80, y: 300 + Math.cos(t * 2) * 110 };
  });
  assert.equal(recognizeShape(letterS), null);

  // A self-crossing figure-eight is not a convex polygon, star or heart.
  const figureEight: Point[] = Array.from({ length: 64 }, (_, i) => {
    const t = (TAU * i) / 63;
    return { x: 300 + Math.cos(t) * 130, y: 300 + Math.sin(2 * t) * 100 };
  });
  assert.equal(recognizeShape(figureEight), null);
});
