/** UI store: settings, navigation stack, transient overlays. */
import { create } from 'zustand';
import { DEFAULT_SETTINGS, type Settings } from '../types';
import { prefs } from '../storage/preferences';

const SETTINGS_KEY = 'bestnotes.settings.v1';

export type Route = { name: 'library' } | { name: 'notebook'; notebookId: string; pageId?: string } | { name: 'pdfReader'; pdfId: string; notebookId?: string };

export interface Toast {
  id: number;
  text: string;
  kind?: 'info' | 'success' | 'error';
}

export interface UIState {
  settings: Settings;
  route: Route;
  toasts: Toast[];
  ready: boolean;
  /** Bumped whenever something changed that sync should pick up quickly. */
  dirtyTick: number;

  hydrate: () => Promise<void>;
  setSettings: (patch: Partial<Settings>) => void;
  setAISettings: (patch: Partial<Settings['ai']>) => void;
  setSyncSettings: (patch: Partial<Settings['sync']>) => void;
  navigate: (route: Route) => void;
  back: () => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  markDirty: () => void;
}

let history: Route[] = [{ name: 'library' }];

export const useUI = create<UIState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  route: { name: 'library' },
  toasts: [],
  ready: false,
  dirtyTick: 0,

  hydrate: async () => {
    const saved = await prefs.get<Partial<Settings>>(SETTINGS_KEY);
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      ...(saved ?? {}),
      ai: { ...DEFAULT_SETTINGS.ai, ...(saved?.ai ?? {}) },
      sync: { ...DEFAULT_SETTINGS.sync, ...(saved?.sync ?? {}) },
      toolbar: { ...DEFAULT_SETTINGS.toolbar, ...(saved?.toolbar ?? {}) },
    };
    if (!settings.sync.deviceId) {
      settings.sync.deviceId = crypto.randomUUID();
    }
    set({ settings, ready: true });
    applyTheme(settings.theme);
  },

  setSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    void prefs.set(SETTINGS_KEY, settings);
    if (patch.theme) applyTheme(patch.theme);
  },

  setAISettings: (patch) => {
    const settings = { ...get().settings, ai: { ...get().settings.ai, ...patch } };
    set({ settings });
    void prefs.set(SETTINGS_KEY, settings);
  },

  setSyncSettings: (patch) => {
    const settings = { ...get().settings, sync: { ...get().settings.sync, ...patch } };
    set({ settings });
    void prefs.set(SETTINGS_KEY, settings);
  },

  navigate: (route) => {
    history.push(route);
    if (history.length > 30) history = history.slice(-30);
    set({ route });
  },

  back: () => {
    history.pop();
    const prev = history[history.length - 1] ?? { name: 'library' };
    set({ route: prev });
  },

  toast: (text, kind = 'info') => {
    const id = Date.now() + Math.random();
    set((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
    setTimeout(() => get().dismissToast(id), kind === 'error' ? 4200 : 2400);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  markDirty: () => set((s) => ({ dirtyTick: s.dirtyTick + 1 })),
}));

export const resetHistory = (route: Route) => {
  history = [route];
  useUI.setState({ route });
};

function applyTheme(theme: Settings['theme']) {
  const root = document.documentElement;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
}
