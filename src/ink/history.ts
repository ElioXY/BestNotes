import type { InkStroke, StrokeHistoryEntry } from '../types';

/** How many stroke actions each page remembers. */
export const HISTORY_LIMIT = 100;

/** Revert one action: drop added strokes, put removed strokes back, restore moved points. */
export function applyUndo(strokes: InkStroke[], entry: StrokeHistoryEntry): InkStroke[] {
  let next = strokes;
  if (entry.add?.length) {
    const ids = new Set(entry.add.map((s) => s.id));
    next = next.filter((s) => !ids.has(s.id));
  }
  if (entry.remove?.length) {
    next = [...next];
    for (const item of [...entry.remove].sort((a, b) => a.index - b.index)) {
      next.splice(Math.min(item.index, next.length), 0, item.stroke);
    }
  }
  if (entry.move?.length) {
    const byId = new Map(entry.move.map((m) => [m.id, m.before]));
    next = next.map((s) => (byId.has(s.id) ? { ...s, points: byId.get(s.id)! } : s));
  }
  return next;
}

/** Apply one action again: add strokes, drop removed strokes, restore moved points. */
export function applyRedo(strokes: InkStroke[], entry: StrokeHistoryEntry): InkStroke[] {
  let next = strokes;
  if (entry.remove?.length) {
    const ids = new Set(entry.remove.map((r) => r.stroke.id));
    next = next.filter((s) => !ids.has(s.id));
  }
  if (entry.add?.length) next = [...next, ...entry.add];
  if (entry.move?.length) {
    const byId = new Map(entry.move.map((m) => [m.id, m.after]));
    next = next.map((s) => (byId.has(s.id) ? { ...s, points: byId.get(s.id)! } : s));
  }
  return next;
}
