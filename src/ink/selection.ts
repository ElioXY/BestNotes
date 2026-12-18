/** Lasso selection helpers. A stroke is selected when it is inside or crosses the loop. */
import type { InkStroke, Point } from '../types';

export function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

const onSegment = (a: Point, b: Point, p: Point) =>
  p.x >= Math.min(a.x, b.x) - 1e-9 &&
  p.x <= Math.max(a.x, b.x) + 1e-9 &&
  p.y >= Math.min(a.y, b.y) - 1e-9 &&
  p.y <= Math.max(a.y, b.y) + 1e-9;

export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  if (Math.abs(d1) < 1e-9 && onSegment(c, d, a)) return true;
  if (Math.abs(d2) < 1e-9 && onSegment(c, d, b)) return true;
  if (Math.abs(d3) < 1e-9 && onSegment(a, b, c)) return true;
  if (Math.abs(d4) < 1e-9 && onSegment(a, b, d)) return true;
  return false;
}

/** True when any point of the stroke is inside the loop or any segment crosses its border. */
export function strokeInPolygon(stroke: InkStroke, poly: Point[]): boolean {
  const pts = stroke.points;
  if (!pts.length || poly.length < 3) return false;
  for (const p of pts) {
    if (pointInPolygon(p, poly)) return true;
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    for (let j = 0; j < poly.length; j++) {
      const c = poly[j];
      const d = poly[(j + 1) % poly.length];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

export function polygonSelect(poly: Point[], strokes: InkStroke[]): string[] {
  if (poly.length < 4) return [];
  const ids: string[] = [];
  for (const stroke of strokes) {
    if (strokeInPolygon(stroke, poly)) ids.push(stroke.id);
  }
  return ids;
}
