/** Pure helpers for pen width, line patterns and stroke stabilization. */
import type { PenStyle, StrokeLineStyle } from '../types';

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/**
 * Width multiplier for a pressure sample.
 * - ballpoint (or zero sensitivity): always 1, a uniform line
 * - fountain: 40%..100% of the base width (the classic pressure pen)
 * - brush: 15%..120% of the base width, with a more expressive range
 */
export function penWidthFactor(
  style: PenStyle | undefined,
  pressure: number | undefined,
  sensitivity: number | undefined,
): number {
  const s = clamp01(sensitivity ?? 1);
  if (style === 'ballpoint' || s === 0) return 1;
  const p = clamp01(pressure ?? 0.6);
  if (style === 'brush') {
    const factor = 0.15 + 1.05 * p;
    return 1 + (factor - 1) * s;
  }
  const factor = 0.4 + 0.6 * Math.max(0.15, p);
  return 1 + (factor - 1) * s;
}

/** Dash pattern, in page units, for non-solid pen strokes. */
export function lineDashPattern(style: StrokeLineStyle | undefined, width: number): number[] | null {
  if (style === 'dashed') return [Math.max(4, width * 2.6), Math.max(3, width * 2.1)];
  if (style === 'dotted') return [0.01, Math.max(2.5, width * 2.2)];
  return null;
}

/** Exponentially smooth a raw sample towards the previous point. `amount` is 0..1. */
export function stabilizePoint(
  prev: { x: number; y: number },
  raw: { x: number; y: number },
  amount: number,
): { x: number; y: number } {
  const s = clamp01(amount);
  if (s <= 0) return { x: raw.x, y: raw.y };
  const dx = raw.x - prev.x;
  const dy = raw.y - prev.y;
  const dist = Math.hypot(dx, dy);
  // Strong stabilization smooths small jitter, but snaps when the hand moves fast.
  let alpha = 1 - 0.82 * s;
  if (dist > 48) alpha = Math.max(alpha, 0.55);
  return { x: prev.x + dx * alpha, y: prev.y + dy * alpha };
}
