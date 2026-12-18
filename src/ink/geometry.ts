import type { InkStroke, Point } from '../types';
import { lineDashPattern, penWidthFactor } from './pen';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Smooth a polyline with quadratic mid-points (the classic "perfect freehand" trick). */
export function traceSmooth(ctx: CanvasRenderingContext2D | Path2D, points: Point[], scale = 1) {
  if (points.length === 0) return;
  if (points.length === 1) {
    const p = points[0];
    ctx.moveTo(p.x * scale, p.y * scale);
    ctx.lineTo(p.x * scale + 0.01, p.y * scale);
    return;
  }
  if (points.length === 2) {
    ctx.moveTo(points[0].x * scale, points[0].y * scale);
    ctx.lineTo(points[1].x * scale, points[1].y * scale);
    return;
  }
  ctx.moveTo(points[0].x * scale, points[0].y * scale);
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const n = points[i + 1];
    const mx = ((p.x + n.x) / 2) * scale;
    const my = ((p.y + n.y) / 2) * scale;
    ctx.quadraticCurveTo(p.x * scale, p.y * scale, mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x * scale, last.y * scale);
}

/** Build a filled variable-width outline for pressure-sensitive pens. */
export function traceVariableWidth(ctx: CanvasRenderingContext2D, stroke: InkStroke, scale = 1) {
  const pts = stroke.points;
  const pressures = stroke.pressures;
  if (pts.length < 2 || !pressures || pressures.length !== pts.length) return false;
  const base = stroke.width * scale;
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const w = (base * penWidthFactor(stroke.penStyle, pressures[i], stroke.pressureSensitivity)) / 2;
    left.push({ x: (pts[i].x + nx * w) * scale, y: (pts[i].y + ny * w) * scale });
    right.push({ x: (pts[i].x - nx * w) * scale, y: (pts[i].y - ny * w) * scale });
  }
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  ctx.fill();
  return true;
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: InkStroke, scale = 1) {
  if (stroke.points.length === 0) return;
  ctx.save();
  const isMarker = stroke.tool === 'highlighter' || stroke.tool === 'tape';
  ctx.globalAlpha = stroke.opacity;
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width * scale;
  ctx.lineCap = isMarker ? 'butt' : 'round';
  ctx.lineJoin = 'round';
  if (isMarker) ctx.globalCompositeOperation = 'multiply';

  const dash = stroke.tool === 'pen' ? lineDashPattern(stroke.lineStyle, stroke.width) : null;
  if (dash) {
    ctx.setLineDash(dash);
    ctx.lineCap = stroke.lineStyle === 'dotted' ? 'round' : 'butt';
  }
  const uniformPen =
    stroke.tool === 'pen' &&
    (stroke.penStyle === 'ballpoint' || stroke.pressureSensitivity === 0 || dash !== null);
  if (!uniformPen && stroke.tool === 'pen' && stroke.pressures && stroke.pressures.length === stroke.points.length) {
    if (traceVariableWidth(ctx, stroke, scale)) {
      ctx.restore();
      return;
    }
  }
  const pts = stroke.points;
  const closedPolygon =
    stroke.tool === 'pen' &&
    (!stroke.pressures || stroke.pressures.length !== pts.length) &&
    pts.length >= 4 &&
    pts.length <= 12 &&
    Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 1;
  ctx.beginPath();
  if (closedPolygon) {
    // Snapped polygons (squares, triangles, hexagons, stars…) keep crisp corners instead of smooth curves.
    ctx.moveTo(pts[0].x * scale, pts[0].y * scale);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x * scale, pts[i].y * scale);
  } else {
    traceSmooth(ctx, pts, scale);
  }
  ctx.stroke();
  ctx.restore();
}

export function strokeBounds(stroke: InkStroke): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of stroke.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const widthBoost = stroke.penStyle === 'brush' ? 1.25 : 1;
  const pad = (stroke.width * widthBoost) / 2 + 2;
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

export function rectsIntersect(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function pointInRect(p: Point, r: Rect) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

/** Distance from point to a segment. */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

export function strokeHitsPoint(stroke: InkStroke, x: number, y: number, radius: number) {
  const r = Math.max(radius, stroke.width / 2 + 4);
  const pts = stroke.points;
  if (pts.length === 1) return Math.hypot(pts[0].x - x, pts[0].y - y) <= r;
  for (let i = 1; i < pts.length; i++) {
    if (distToSegment(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= r) return true;
  }
  return false;
}

/** Simplify a point list with the Ramer–Douglas–Peucker algorithm (keeps ink light). */
export function simplify(points: Point[], epsilon = 0.6): Point[] {
  if (points.length < 3) return points;
  const sq = epsilon * epsilon;
  const first = 0;
  const last = points.length - 1;
  const keep = new Uint8Array(points.length);
  keep[first] = 1;
  keep[last] = 1;
  const stack: [number, number][] = [[first, last]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxDist = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = distToSegmentSq(points[i].x, points[i].y, points[s].x, points[s].y, points[e].x, points[e].y);
      if (d > maxDist) {
        maxDist = d;
        idx = i;
      }
    }
    if (maxDist > sq && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  const out: Point[] = [];
  for (let i = 0; i < points.length; i++) if (keep[i]) out.push(points[i]);
  return out;
}

function distToSegmentSq(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}
