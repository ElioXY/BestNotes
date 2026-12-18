/** Geometry helpers for the on-screen ruler that snaps ink to straight lines. */
import type { Point, RulerUnit } from '../types';

export interface RulerGuide {
  /** Center of the ruler, in page coordinates. */
  x: number;
  y: number;
  /** Rotation in radians (clockwise on screen). */
  angle: number;
  /** Long side, in page pixels. */
  length: number;
  /** Short side, in page pixels. */
  thickness: number;
  /** Measuring units printed on the ruler. */
  unit?: RulerUnit;
}

export const RULER_LENGTH = 900;
export const RULER_THICKNESS = 104;

/**
 * Scale of the page: a portrait page is A4 (210 mm wide) at 1240 px, so the
 * ruler ticks match real paper measurements and grow with zoom.
 */
export const RULER_PX_PER_MM = 1240 / 210;
export const RULER_PX_PER_CM = RULER_PX_PER_MM * 10;
export const RULER_PX_PER_IN = RULER_PX_PER_MM * 25.4;

export type RulerEdge = 'top' | 'bottom';

/** Default ruler: horizontal across the middle-top of the page. */
export function defaultRuler(pageW: number, pageH: number, unit: RulerUnit = 'cm'): RulerGuide {
  return {
    x: pageW / 2,
    y: pageH * 0.34,
    angle: 0,
    length: Math.min(RULER_LENGTH, pageW * 0.74),
    thickness: RULER_THICKNESS,
    unit,
  };
}

/** Local axes: `u` runs along the ruler, `n` points through the top marked edge. */
export function rulerAxes(ruler: RulerGuide) {
  const ux = Math.cos(ruler.angle);
  const uy = Math.sin(ruler.angle);
  const nx = Math.sin(ruler.angle);
  const ny = -Math.cos(ruler.angle);
  return { ux, uy, nx, ny };
}

/** True when a page point is on the ruler body (with optional tolerance). */
export function rulerContains(ruler: RulerGuide, p: Point, pad = 0): boolean {
  const { ux, uy, nx, ny } = rulerAxes(ruler);
  const dx = p.x - ruler.x;
  const dy = p.y - ruler.y;
  const along = dx * ux + dy * uy;
  const normal = dx * nx + dy * ny;
  return Math.abs(along) <= ruler.length / 2 + pad && Math.abs(normal) <= ruler.thickness / 2 + pad;
}

/** The long edge closest to a point on the ruler body. */
export function rulerNearestEdge(ruler: RulerGuide, p: Point): RulerEdge {
  const { nx, ny } = rulerAxes(ruler);
  const normal = (p.x - ruler.x) * nx + (p.y - ruler.y) * ny;
  return normal >= 0 ? 'top' : 'bottom';
}

/**
 * Project a point onto one of the ruler's long edges; strokes drawn on the
 * ruler follow it. The result stays within the ruler length, like a stencil.
 */
export function rulerEdgePoint(
  ruler: RulerGuide,
  p: Point,
  edge: RulerEdge = 'top',
  clampToLength = true,
): Point {
  const { ux, uy, nx, ny } = rulerAxes(ruler);
  const dx = p.x - ruler.x;
  const dy = p.y - ruler.y;
  let along = dx * ux + dy * uy;
  if (clampToLength) {
    const half = ruler.length / 2;
    along = Math.max(-half, Math.min(half, along));
  }
  const side = (edge === 'top' ? 1 : -1) * (ruler.thickness / 2);
  return {
    x: ruler.x + ux * along + nx * side,
    y: ruler.y + uy * along + ny * side,
  };
}

/** Keep the whole ruler (plus a small margin) inside the page while moving or rotating. */
export function clampRuler(ruler: RulerGuide, pageW: number, pageH: number): RulerGuide {
  const c = Math.abs(Math.cos(ruler.angle));
  const s = Math.abs(Math.sin(ruler.angle));
  const margin = 16;
  const halfW = (ruler.length / 2) * c + (ruler.thickness / 2) * s + margin;
  const halfH = (ruler.length / 2) * s + (ruler.thickness / 2) * c + margin;
  const minX = Math.min(halfW, pageW / 2);
  const maxX = Math.max(pageW - halfW, pageW / 2);
  const minY = Math.min(halfH, pageH / 2);
  const maxY = Math.max(pageH - halfH, pageH / 2);
  return {
    ...ruler,
    x: Math.max(minX, Math.min(maxX, ruler.x)),
    y: Math.max(minY, Math.min(maxY, ruler.y)),
  };
}

/** Snap an angle to the nearest 15° step when it is very close, for clean horizontal/vertical lines. */
export function snapRulerAngle(angle: number, tolerance = 0.08): number {
  const step = Math.PI / 12;
  const nearest = Math.round(angle / step) * step;
  return Math.abs(angle - nearest) <= tolerance ? nearest : angle;
}

/** Ruler orientation in degrees, folded into 0..180 (the ruler is symmetric). */
export function rulerAngleDegrees(ruler: RulerGuide): number {
  const deg = ((ruler.angle * 180) / Math.PI) % 180;
  const folded = deg < 0 ? deg + 180 : deg;
  return Math.round(folded * 10) / 10;
}

export function rulerPxPerUnit(unit: RulerUnit | undefined): number {
  return unit === 'in' ? RULER_PX_PER_IN : RULER_PX_PER_CM;
}
