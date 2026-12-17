/** Shared Pomodoro timer so the library card and the in-editor mini timer stay in sync. */
import { create } from 'zustand';
import { useUI } from './ui';

export type FocusMode = 'focus' | 'break';

export const FOCUS_DURATIONS: Record<FocusMode, number> = { focus: 25 * 60, break: 5 * 60 };
const STORAGE_KEY = 'bestnotes.focus.v1';

interface Saved {
  mode: FocusMode;
  remaining: number;
  endsAt: number | null;
}

function loadSaved(): Saved {
  const fallback: Saved = { mode: 'focus', remaining: FOCUS_DURATIONS.focus, endsAt: null };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const data = JSON.parse(raw) as Partial<Saved>;
    const mode: FocusMode = data.mode === 'break' ? 'break' : 'focus';
    const remaining =
      typeof data.remaining === 'number' && data.remaining > 0 && data.remaining <= FOCUS_DURATIONS[mode]
        ? data.remaining
        : FOCUS_DURATIONS[mode];
    return { mode, remaining, endsAt: typeof data.endsAt === 'number' ? data.endsAt : null };
  } catch {
    return fallback;
  }
}

export interface FocusState extends Saved {
  toggle: () => void;
  reset: () => void;
  chooseMode: (mode: FocusMode) => void;
  /** Advances the countdown; safe to call from several mounted timers. */
  tick: () => void;
}

function persist(state: Saved) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or disabled: the timer still works for this session */
  }
}

export const useFocus = create<FocusState>((set, get) => {
  const apply = (next: Saved) => {
    persist(next);
    set(next);
  };

  return {
    ...loadSaved(),

    toggle: () => {
      const { endsAt, remaining, mode } = get();
      if (endsAt != null) {
        const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
        apply({ mode, remaining: left, endsAt: null });
      } else {
        apply({ mode, remaining, endsAt: Date.now() + remaining * 1000 });
      }
    },

    reset: () => {
      const { mode } = get();
      apply({ mode, remaining: FOCUS_DURATIONS[mode], endsAt: null });
    },

    chooseMode: (mode) => apply({ mode, remaining: FOCUS_DURATIONS[mode], endsAt: null }),

    tick: () => {
      const { endsAt, mode, remaining } = get();
      if (endsAt == null) return;
      const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      if (left > 0) {
        if (left !== remaining) apply({ mode, remaining: left, endsAt });
        return;
      }
      const next: FocusMode = mode === 'focus' ? 'break' : 'focus';
      apply({ mode: next, remaining: FOCUS_DURATIONS[next], endsAt: null });
      useUI
        .getState()
        .toast(mode === 'focus' ? 'Sesión completada. Tómate un respiro.' : 'Pausa terminada. Vamos otra vez.', 'success');
    },
  };
});
