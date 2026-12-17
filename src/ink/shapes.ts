/**
 * Smart shape recognition: turns rough hand-drawn strokes into clean shapes.
 * Supports straight lines, triangles, squares, rectangles, diamonds, parallelograms,
 * trapezoids, pentagons, hexagons, circles, ellipses, stars, sparkles and hearts.
 */
import type { Point } from '../types';

export type ShapeKind =
  | 'line'
  | 'triangle'
  | 'square'
  | 'rect'
  | 'diamond'
  | 'parallelogram'
  | 'trapezoid'
  | 'pentagon'
  | 'hexagon'
  | 'heptagon'
  | 'octagon'
  | 'circle'
  | 'ellipse'
  | 'star'
  | 'sparkle'
  | 'heart';

export interface RecognizedShape {
  kind: ShapeKind;
  points: Point[];
}

const MIN_SIDE = 46;
const MIN_PATH = 140;
const MIN_LINE = 58;
const PROFILE_SAMPLES = 72;
const CLOSED_SAMPLES = 144;

function bounds(points: Point[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function meanPoint(points: Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

function dedupeConsecutive(points: Point[], eps = 0.05): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > eps) out.push(p);
  }
  return out;
}

function polygonPoints(corners: Point[]): Point[] {
  return [...corners, { x: corners[0].x, y: corners[0].y }];
}

function ellipsePoints(cx: number, cy: number, rx: number, ry: number, count = 40, rotation = 0): Point[] {
  const cs = Math.cos(rotation);
  const sn = Math.sin(rotation);
  const pts: Point[] = [];
  for (let i = 0; i <= count; i++) {
    const a = -Math.PI / 2 + (Math.PI * 2 * i) / count;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    pts.push({ x: cx + x * cs - y * sn, y: cy + x * sn + y * cs });
  }
  return pts;
}

function resampleOpen(points: Point[], count: number): Point[] {
  const cumulative: number[] = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + dist(points[i - 1], points[i]));
  const total = cumulative[cumulative.length - 1];
  if (total <= 0) return Array.from({ length: count }, () => ({ ...points[0] }));
  const out: Point[] = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const target = (total * i) / Math.max(1, count - 1);
    while (seg < points.length - 2 && cumulative[seg + 1] < target) seg++;
    const a = points[seg];
    const b = points[seg + 1];
    const span = cumulative[seg + 1] - cumulative[seg];
    const t = span > 0 ? Math.min(1, Math.max(0, (target - cumulative[seg]) / span)) : 0;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

/** Uniform samples around a closed ring. The ring must not repeat its first point. */
function resampleClosed(ring: Point[], count: number): Point[] {
  const seq = [...ring, ring[0]];
  const cumulative: number[] = [0];
  for (let i = 1; i < seq.length; i++) cumulative.push(cumulative[i - 1] + dist(seq[i - 1], seq[i]));
  const total = cumulative[cumulative.length - 1];
  if (total <= 0) return Array.from({ length: count }, () => ({ ...ring[0] }));
  const out: Point[] = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const target = (total * i) / count;
    while (seg < seq.length - 2 && cumulative[seg + 1] < target) seg++;
    const a = seq[seg];
    const b = seq[seg + 1];
    const span = cumulative[seg + 1] - cumulative[seg];
    const t = span > 0 ? Math.min(1, Math.max(0, (target - cumulative[seg]) / span)) : 0;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

function pointLineDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

/** Ramer–Douglas–Peucker simplification of an open polyline. */
function rdp(points: Point[], eps: number): Point[] {
  if (points.length <= 2) return points.slice();
  const a = points[0];
  const b = points[points.length - 1];
  let maxDist = -1;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = pointLineDistance(points[i], a, b);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist <= eps) return [a, b];
  const left = rdp(points.slice(0, index + 1), eps);
  const right = rdp(points.slice(index), eps);
  return [...left.slice(0, -1), ...right];
}

function cornerAngle(prev: Point, cur: Point, next: Point): number {
  const ax = prev.x - cur.x;
  const ay = prev.y - cur.y;
  const bx = next.x - cur.x;
  const by = next.y - cur.y;
  const la = Math.hypot(ax, ay);
  const lb = Math.hypot(bx, by);
  if (la < 1e-9 || lb < 1e-9) return Math.PI;
  const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)));
  return Math.acos(cos);
}

function removeNearDuplicates(corners: Point[], eps: number): Point[] {
  const out: Point[] = [];
  for (const c of corners) {
    if (!out.length || dist(out[out.length - 1], c) > eps) out.push(c);
  }
  if (out.length > 1 && dist(out[0], out[out.length - 1]) <= eps) out.pop();
  return out;
}

function removeCollinear(corners: Point[]): Point[] {
  const result = corners.slice();
  let changed = true;
  while (changed && result.length > 3) {
    changed = false;
    for (let i = 0; i < result.length; i++) {
      const n = result.length;
      const angle = cornerAngle(result[(i - 1 + n) % n], result[i], result[(i + 1) % n]);
      if (angle > Math.PI - 0.32) {
        result.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return result;
}

/** Merge corners that sit almost on top of each other (noise around a single drawn corner). */
function mergeClustered(corners: Point[], eps: number): Point[] {
  const merged = corners.slice();
  let changed = true;
  while (changed && merged.length > 3) {
    changed = false;
    const n = merged.length;
    let total = 0;
    let shortest = 0;
    let shortestLen = Infinity;
    for (let i = 0; i < n; i++) {
      const d = dist(merged[i], merged[(i + 1) % n]);
      total += d;
      if (d < shortestLen) {
        shortestLen = d;
        shortest = i;
      }
    }
    if (shortestLen < Math.max(eps * 1.9, total * 0.035)) {
      const a = merged[shortest];
      const b = merged[(shortest + 1) % n];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (shortest === n - 1) {
        merged[0] = mid;
        merged.pop();
      } else {
        merged[shortest] = mid;
        merged.splice(shortest + 1, 1);
      }
      changed = true;
    }
  }
  return merged;
}

/** Closed-loop RDP: split the loop at two far-apart points, simplify both halves, clean up. */
function simplifyClosed(ring: Point[], eps: number): Point[] {
  const n = ring.length;
  let far = 1;
  let maxD = -1;
  for (let i = 1; i < n; i++) {
    const d = dist(ring[0], ring[i]);
    if (d > maxD) {
      maxD = d;
      far = i;
    }
  }
  const firstChain = ring.slice(0, far + 1);
  const secondChain = [...ring.slice(far), ring[0]];
  const a = rdp(firstChain, eps);
  const b = rdp(secondChain, eps);
  let merged = [...a.slice(0, -1), ...b.slice(0, -1)];
  merged = removeNearDuplicates(merged, Math.max(1.4, eps * 0.25));
  merged = removeCollinear(merged);
  return mergeClustered(merged, eps);
}

function isConvex(corners: Point[]): boolean {
  const n = corners.length;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % n];
    const c = corners[(i + 2) % n];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) continue;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

function meanDistanceToEdges(ring: Point[], corners: Point[]): number {
  let total = 0;
  for (const p of ring) {
    let best = Infinity;
    for (let i = 0; i < corners.length; i++) {
      const d = distToSegment(p, corners[i], corners[(i + 1) % corners.length]);
      if (d < best) best = d;
    }
    total += best;
  }
  return total / ring.length;
}

/* ── Straight open lines ───────────────────────────────────────────────── */

function recognizeLine(points: Point[]): RecognizedShape | null {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const chord = dist(first, last);
  if (chord < MIN_LINE) return null;
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  let path = 0;
  let maxDev = 0;
  let backwards = 0;
  let prevT = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i > 0) path += dist(points[i - 1], p);
    const t = ((p.x - first.x) * dx + (p.y - first.y) * dy) / (chord * chord);
    maxDev = Math.max(maxDev, pointLineDistance(p, first, last));
    if (t < prevT - 0.06) backwards++;
    prevT = Math.max(prevT, t);
  }
  if (path > chord * 1.04) return null;
  if (maxDev > Math.max(3, chord * 0.035)) return null;
  if (backwards > 2) return null;
  return { kind: 'line', points: [{ x: first.x, y: first.y }, { x: last.x, y: last.y }] };
}

/* ── Random closed shapes (stars, sparkles, hearts) ─────────────────────── */

type SpecialKind = 'star' | 'sparkle' | 'heart';

interface RadialProfile {
  center: Point;
  rms: number;
  values: number[];
}

/** Radius of the outline at evenly spaced angles around the center, using ray/edge intersections. */
function radialProfile(ring: Point[], samples = PROFILE_SAMPLES): RadialProfile | null {
  const center = meanPoint(ring);
  const n = ring.length;
  const raw: number[] = [];
  for (let j = 0; j < samples; j++) {
    const angle = -Math.PI + (Math.PI * 2 * j) / samples;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      const ax = a.x - center.x;
      const ay = a.y - center.y;
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const denom = dirX * ey - dirY * ex;
      if (Math.abs(denom) < 1e-12) continue;
      const t = (ax * ey - ay * ex) / denom;
      const u = (ax * dirY - ay * dirX) / denom;
      if (t > 1e-4 && u >= -1e-4 && u <= 1 + 1e-4 && t < best) best = t;
    }
    if (!Number.isFinite(best)) return null;
    raw.push(best);
  }
  const rms = Math.sqrt(raw.reduce((s, r) => s + r * r, 0) / samples);
  if (!Number.isFinite(rms) || rms < 1e-9) return null;
  return { center, rms, values: raw.map((r) => r / rms) };
}

const STAR_RATIO = 0.42;
const SPARKLE_RATIO = 0.36;

function starVertices(points: 4 | 5, outer: number, inner: number): Point[] {
  const total = points * 2;
  const out: Point[] = [];
  for (let i = 0; i < total; i++) {
    const angle = -Math.PI / 2 + (Math.PI * i) / points;
    const r = i % 2 === 0 ? outer : inner;
    out.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  return out;
}

function heartRing(count = 96): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < count; i++) {
    const t = (Math.PI * 2 * i) / count;
    const x = 16 * Math.sin(t) ** 3;
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    pts.push({ x, y });
  }
  return pts;
}

interface SpecialTemplate {
  kind: SpecialKind;
  profile: number[];
  rms: number; // radial rms of the template at its native scale
  corners?: Point[]; // unit outer-radius vertices for stars
  unitRing?: Point[]; // heart outline centered and scaled to radial rms 1
  ratio?: number;
}

function buildTemplate(kind: SpecialKind): SpecialTemplate {
  if (kind === 'heart') {
    const dense = resampleClosed(heartRing(128), 240);
    const prof = radialProfile(dense)!;
    const unitRing = dense.map((p) => ({
      x: (p.x - prof.center.x) / prof.rms,
      y: (p.y - prof.center.y) / prof.rms,
    }));
    return { kind, profile: prof.values, rms: prof.rms, unitRing };
  }
  const points = kind === 'star' ? 5 : 4;
  const ratio = kind === 'star' ? STAR_RATIO : SPARKLE_RATIO;
  const corners = starVertices(points, 1, ratio);
  const dense = resampleClosed(corners, 240);
  const prof = radialProfile(dense)!;
  return { kind, profile: prof.values, rms: prof.rms, corners, ratio };
}

const SPECIAL_TEMPLATES: SpecialTemplate[] = [buildTemplate('star'), buildTemplate('sparkle'), buildTemplate('heart')];
const SPECIAL_THRESHOLDS: Record<SpecialKind, number> = { star: 0.15, sparkle: 0.17, heart: 0.135 };

function bestShiftError(input: number[], template: number[]): { error: number; shift: number } {
  const k = input.length;
  let bestError = Infinity;
  let bestShift = 0;
  for (let shift = 0; shift < k; shift++) {
    let sum = 0;
    for (let j = 0; j < k; j++) {
      const d = input[j] - template[(j - shift + k) % k];
      sum += d * d;
    }
    const error = Math.sqrt(sum / k);
    if (error < bestError) {
      bestError = error;
      bestShift = shift;
    }
  }
  return { error: bestError, shift: bestShift };
}

function rotatePoint(p: Point, angle: number): Point {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

function recognizeSpecial(ring: Point[]): RecognizedShape | null {
  const profile = radialProfile(ring);
  if (!profile) return null;
  let best: { template: SpecialTemplate; error: number; shift: number } | null = null;
  for (const template of SPECIAL_TEMPLATES) {
    const match = bestShiftError(profile.values, template.profile);
    if (!best) best = { template, ...match };
    else if (match.error < best.error) best = { template, ...match };
  }
  if (!best || best.error > SPECIAL_THRESHOLDS[best.template.kind]) return null;
  const { template, shift } = best;
  const rotation = (shift * Math.PI * 2) / PROFILE_SAMPLES;
  if (template.kind === 'heart' && template.unitRing) {
    const scale = profile.rms;
    const pts = template.unitRing.map((p) => {
      const r = rotatePoint(p, rotation);
      return { x: profile.center.x + r.x * scale, y: profile.center.y + r.y * scale };
    });
    return { kind: 'heart', points: polygonPoints(pts) };
  }
  if (template.corners) {
    const scale = profile.rms / template.rms;
    const ratio = template.ratio ?? 0.42;
    const outer = template.corners.filter((_, i) => i % 2 === 0);
    const count = outer.length;
    const pts: Point[] = [];
    for (let i = 0; i < count; i++) {
      const baseAngle = Math.atan2(template.corners[i * 2].y, template.corners[i * 2].x) + rotation;
      pts.push({ x: profile.center.x + Math.cos(baseAngle) * scale, y: profile.center.y + Math.sin(baseAngle) * scale });
      const innerAngle = baseAngle + Math.PI / count;
      pts.push({ x: profile.center.x + Math.cos(innerAngle) * scale * ratio, y: profile.center.y + Math.sin(innerAngle) * scale * ratio });
    }
    return { kind: template.kind === 'star' ? 'star' : 'sparkle', points: polygonPoints(pts) };
  }
  return null;
}

/* ── Polygons ──────────────────────────────────────────────────────────── */

function polygonRotation(corners: Point[], center: Point, sides: number): number {
  let cosSum = 0;
  let sinSum = 0;
  for (const p of corners) {
    const angle = Math.atan2(p.y - center.y, p.x - center.x);
    cosSum += Math.cos(sides * angle);
    sinSum += Math.sin(sides * angle);
  }
  return Math.atan2(sinSum, cosSum) / sides;
}

function regularPolygon(center: Point, radius: number, sides: number, rotation: number): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = rotation + (Math.PI * 2 * i) / sides;
    pts.push({ x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius });
  }
  return pts;
}

function classifyQuad(corners: Point[]): RecognizedShape | null {
  const [p0, p1, p2, p3] = corners;
  const center = meanPoint(corners);
  const s0 = { x: p1.x - p0.x, y: p1.y - p0.y };
  const s1 = { x: p2.x - p1.x, y: p2.y - p1.y };
  const s2 = { x: p2.x - p3.x, y: p2.y - p3.y };
  const s3 = { x: p3.x - p0.x, y: p3.y - p0.y };
  const L0 = Math.hypot(s0.x, s0.y);
  const L1 = Math.hypot(s1.x, s1.y);
  const L2 = Math.hypot(s2.x, s2.y);
  const L3 = Math.hypot(s3.x, s3.y);
  if (Math.min(L0, L1, L2, L3) < 1e-6) return null;
  const angles = [
    cornerAngle(p3, p0, p1),
    cornerAngle(p0, p1, p2),
    cornerAngle(p1, p2, p3),
    cornerAngle(p2, p3, p0),
  ];
  const rightTol = (16 * Math.PI) / 180;

  if (angles.every((a) => Math.abs(a - Math.PI / 2) <= rightTol)) {
    const unit = (v: Point) => {
      const l = Math.hypot(v.x, v.y) || 1;
      return { x: v.x / l, y: v.y / l };
    };
    const u0 = unit(s0);
    const u2 = unit(s2);
    const u = unit({ x: u0.x + u2.x, y: u0.y + u2.y });
    const v0 = unit(s1);
    const v3 = unit(s3);
    let vx = v0.x + v3.x;
    let vy = v0.y + v3.y;
    const alongU = vx * u.x + vy * u.y;
    vx -= u.x * alongU;
    vy -= u.y * alongU;
    const v = unit({ x: vx, y: vy });
    const sideU = (L0 + L2) / 2;
    const sideV = (L1 + L3) / 2;
    const ratio = sideU / sideV;
    const isSquare = ratio >= 0.8 && ratio <= 1.25;
    const a = isSquare ? (sideU + sideV) / 2 : sideU;
    const b = isSquare ? (sideU + sideV) / 2 : sideV;
    const hu = { x: (u.x * a) / 2, y: (u.y * a) / 2 };
    const hv = { x: (v.x * b) / 2, y: (v.y * b) / 2 };
    const pts = [
      { x: center.x - hu.x - hv.x, y: center.y - hu.y - hv.y },
      { x: center.x + hu.x - hv.x, y: center.y + hu.y - hv.y },
      { x: center.x + hu.x + hv.x, y: center.y + hu.y + hv.y },
      { x: center.x - hu.x + hv.x, y: center.y - hu.y + hv.y },
    ];
    return { kind: isSquare ? 'square' : 'rect', points: polygonPoints(pts) };
  }

  const maxL = Math.max(L0, L1, L2, L3);
  const minL = Math.min(L0, L1, L2, L3);
  const rhombusAngles = angles.every((a) => a > (50 * Math.PI) / 180 && a < (130 * Math.PI) / 180);
  if (maxL / minL <= 1.32 && rhombusAngles) {
    const axes = [
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
    ];
    const used = new Set<number>();
    let axisAligned = true;
    for (const c of corners) {
      const dx = c.x - center.x;
      const dy = c.y - center.y;
      const len = Math.hypot(dx, dy) || 1;
      let bestAxis = -1;
      let bestDot = -2;
      for (let k = 0; k < axes.length; k++) {
        const dot = (dx / len) * axes[k].x + (dy / len) * axes[k].y;
        if (dot > bestDot) {
          bestDot = dot;
          bestAxis = k;
        }
      }
      if (bestDot < Math.cos((26 * Math.PI) / 180) || used.has(bestAxis)) {
        axisAligned = false;
        break;
      }
      used.add(bestAxis);
    }
    if (axisAligned) {
      const b = bounds(corners);
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      return {
        kind: 'diamond',
        points: polygonPoints([
          { x: cx, y: b.minY },
          { x: b.maxX, y: cy },
          { x: cx, y: b.maxY },
          { x: b.minX, y: cy },
        ]),
      };
    }
    return { kind: 'diamond', points: polygonPoints(corners) };
  }

  const parallel = (a: Point, b: Point) => {
    const la = Math.hypot(a.x, a.y) || 1;
    const lb = Math.hypot(b.x, b.y) || 1;
    return Math.abs((a.x * b.x + a.y * b.y) / (la * lb)) >= Math.cos((12 * Math.PI) / 180);
  };
  const parallelA = parallel(s0, s2);
  const parallelB = parallel(s1, s3);
  if (parallelA && parallelB) {
    const e1 = { x: (s0.x + s2.x) / 2, y: (s0.y + s2.y) / 2 };
    const e2 = { x: (s1.x + s3.x) / 2, y: (s1.y + s3.y) / 2 };
    const a = { x: center.x - (e1.x + e2.x) / 2, y: center.y - (e1.y + e2.y) / 2 };
    const b = { x: a.x + e1.x, y: a.y + e1.y };
    const c = { x: b.x + e2.x, y: b.y + e2.y };
    const d = { x: a.x + e2.x, y: a.y + e2.y };
    return { kind: 'parallelogram', points: polygonPoints([a, b, c, d]) };
  }
  if (parallelA || parallelB) {
    return { kind: 'trapezoid', points: polygonPoints(corners) };
  }
  return null;
}

const POLYGON_KINDS: Record<number, ShapeKind> = {
  5: 'pentagon',
  6: 'hexagon',
  7: 'heptagon',
  8: 'octagon',
};

function recognizePolygon(ring: Point[], diag: number): RecognizedShape | null {
  const epsilon = Math.max(2.2, diag * 0.026);
  const corners = simplifyClosed(ring, epsilon);
  const n = corners.length;
  if (n < 3 || n > 8) return null;
  if (!isConvex(corners)) return null;
  const angles = corners.map((c, i) => cornerAngle(corners[(i + n - 1) % n], c, corners[(i + 1) % n]));
  if (angles.some((a) => a < 0.24 || a > Math.PI - 0.12)) return null;
  const fit = meanDistanceToEdges(ring, corners);
  if (fit > diag * 0.05) return null;

  if (n === 3) return { kind: 'triangle', points: polygonPoints(corners) };
  if (n === 4) return classifyQuad(corners);

  const center = meanPoint(corners);
  const radii = corners.map((c) => dist(c, center));
  const avgRadius = radii.reduce((s, r) => s + r, 0) / radii.length;
  const spread = Math.sqrt(radii.reduce((s, r) => s + (r - avgRadius) ** 2, 0) / radii.length) / avgRadius;
  const kind = POLYGON_KINDS[n];
  if (spread < 0.14) {
    return { kind, points: polygonPoints(regularPolygon(center, avgRadius, n, polygonRotation(corners, center, n))) };
  }
  return { kind, points: polygonPoints(corners) };
}

/** Ellipses drawn at an angle: fit the main axis from the covariance, then check the ellipse error. */
function recognizeRotatedEllipse(ring: Point[]): RecognizedShape | null {
  const center = meanPoint(ring);
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const p of ring) {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
  }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  const local = ring.map((p) => {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    const u = dx * cos + dy * sin;
    const v = -dx * sin + dy * cos;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
    return { u, v };
  });
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  const ru = (maxU - minU) / 2;
  const rv = (maxV - minV) / 2;
  if (Math.min(ru, rv) < MIN_SIDE / 2) return null;
  let error = 0;
  for (const p of local) error += Math.abs(Math.hypot((p.u - cu) / ru, (p.v - cv) / rv) - 1);
  error /= local.length;
  if (error > 0.11) return null;
  const cx = center.x + cu * cos - cv * sin;
  const cy = center.y + cu * sin + cv * cos;
  const aspect = ru / rv;
  if (aspect >= 0.8 && aspect <= 1.25) {
    const r = (ru + rv) / 2;
    return { kind: 'circle', points: ellipsePoints(cx, cy, r, r) };
  }
  return { kind: 'ellipse', points: ellipsePoints(cx, cy, ru, rv, 40, angle) };
}

/* ── Entry point ───────────────────────────────────────────────────────── */

/**
 * Returns a clean shape when the stroke clearly looks like a line, polygon, circle,
 * ellipse, star or heart. Other open curves, tiny marks and scribbles return null so
 * normal handwriting is never touched.
 */
export function recognizeShape(input: Point[]): RecognizedShape | null {
  const points = dedupeConsecutive(input.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  if (points.length < 2) return null;

  const line = recognizeLine(points);
  if (line) return line;
  if (points.length < 6) return null;

  let path = 0;
  for (let i = 1; i < points.length; i++) path += dist(points[i - 1], points[i]);
  const { minX, minY, maxX, maxY, w, h } = bounds(points);
  if (Math.min(w, h) < MIN_SIDE || path < MIN_PATH) return null;

  const first = points[0];
  const last = points[points.length - 1];
  const closure = dist(last, first);
  if (closure > 0.3 * Math.min(w, h)) return null;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = w / 2;
  const ry = h / 2;
  const diag = Math.hypot(w, h);

  // How closely the stroke follows an ellipse with the same bounding box.
  let radialError = 0;
  const quadrants = new Set<number>();
  for (const p of points) {
    const dx = (p.x - cx) / rx;
    const dy = (p.y - cy) / ry;
    radialError += Math.abs(Math.hypot(dx, dy) - 1);
    const angle = Math.atan2(dy, dx);
    quadrants.add(Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 4) % 4);
  }
  radialError /= points.length;

  const ring = resampleClosed(points, CLOSED_SAMPLES);

  const special = recognizeSpecial(ring);
  if (special) return special;

  const polygon = recognizePolygon(ring, diag);
  if (polygon) return polygon;

  if (radialError < 0.11 && quadrants.size >= 4) {
    const aspect = w / h;
    if (aspect >= 0.8 && aspect <= 1.25) {
      const r = (rx + ry) / 2;
      return { kind: 'circle', points: ellipsePoints(cx, cy, r, r) };
    }
    return { kind: 'ellipse', points: ellipsePoints(cx, cy, rx, ry) };
  }
  return recognizeRotatedEllipse(ring);
}
