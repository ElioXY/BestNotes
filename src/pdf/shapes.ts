/** Screen Snip helpers: build vector strokes for circles, lines and arrows. */
import { nanoid } from 'nanoid';
import type { InkStroke, Point } from '../types';

export function makeStroke(points: Point[], color: string, width: number): InkStroke {
  return { id: nanoid(10), tool: 'pen', color, width, opacity: 1, points };
}

export function circleStroke(center: Point, radius: number, color: string, width: number, steps = 64): InkStroke {
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    points.push({ x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius });
  }
  return makeStroke(points, color, width);
}

export function lineStroke(a: Point, b: Point, color: string, width: number): InkStroke {
  return makeStroke([a, b], color, width);
}

export function arrowStroke(a: Point, b: Point, color: string, width: number): InkStroke[] {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const head = 26;
  const left = { x: b.x - Math.cos(angle - 0.5) * head, y: b.y - Math.sin(angle - 0.5) * head };
  const right = { x: b.x - Math.cos(angle + 0.5) * head, y: b.y - Math.sin(angle + 0.5) * head };
  return [lineStroke(a, b, color, width), lineStroke(left, b, color, width), lineStroke(right, b, color, width)];
}
