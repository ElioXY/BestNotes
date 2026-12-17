/** Geometry helpers for the on-screen ruler that snaps ink to straight lines. */
import type { Point } from '../types';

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
}

export const RULER_LENGTH = 860;
export const RULER_THICKNESS = 128;

/** Default ruler: horizontal across the middle-top of the page. */
export function defaultRuler(pageW: number, pageH: number): RulerGuide {
  return {
    x: pageW / 2,
    y: pageH * 0.34,
    angle: 0,
    length: Math.min(RULER_LENGTH, pageW * 0.74),
    thickness: RULER_THICKNESS,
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

/** Project a point onto the ruler's top edge; strokes drawn on the ruler follow it. */
export function rulerEdgePoint(ruler: RulerGuide, p: Point): Point {
  const { ux, uy, nx, ny } = rulerAxes(ruler);
  const dx = p.x - ruler.x;
  const dy = p.y - ruler.y;
  const along = dx * ux + dy * uy;
  return {
    x: ruler.x + ux * along + nx * (ruler.thickness / 2),
    y: ruler.y + uy * along + ny * (ruler.thickness / 2),
  };
}

/** Keep the whole ruler (plus a small margin) inside the page while moving or rotating. */
export function clampRuler(ruler: RulerGuide, pageW: number, pageH: number): RulerGuide {
  const c = Math.abs(Math.cos(ruler.angle));
  const s = Math.abs(Math.sin(ruler.angle));
  const margin = 56;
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
export function snapRulerAngle(angle: number, tolerance = 0.045): number {
  const step = Math.PI / 12;
  const nearest = Math.round(angle / step) * step;
  return Math.abs(angle - nearest) <= tolerance ? nearest : angle;
}
