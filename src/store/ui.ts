/** UI store: settings, navigation stack, transient overlays. */
import { create } from 'zustand';
import { DEFAULT_SETTINGS, type Settings } from '../types';
import { prefs } from '../storage/preferences';

const SETTINGS_KEY = 'bestnotes.settings.v1';

export type Route =
  | { name: 'library' }
  | { name: 'notebook'; notebookId: string; pageId?: string }
  | { name: 'pdfReader'; pdfId: string; notebookId?: string }
  | { name: 'split'; leftId: string; rightId: string };

export interface Toast {
  id: number;
  text: string;
  kind?: 'info' | 'success' | 'error';
}

/** A notebook opened in the top tab bar. */
export interface NotebookTab {
  notebookId: string;
  pageId?: string;
}

export interface UIState {
  settings: Settings;
  route: Route;
  /** Notebooks open in the top tab bar; the active one is `route.notebookId`. */
  tabs: NotebookTab[];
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
  /** Switch to an open tab without adding a new one. */
  selectTab: (notebookId: string) => void;
  /** Close one tab; closing the active tab focuses its neighbour or the library. */
  closeTab: (notebookId: string) => void;
  /** Remember the page shown in a tab so switching tabs restores it. */
  setTabPage: (notebookId: string, pageId: string) => void;
  /** Go back to the library but keep the open tabs. */
  goLibrary: () => void;
  /** Remove tabs whose notebook no longer exists in the library. */
  pruneTabs: (validNotebookIds: string[]) => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  markDirty: () => void;
}

let history: Route[] = [{ name: 'library' }];

const replaceNotebookHistory = (route: Route) => {
  const last = history[history.length - 1];
  if (last?.name === 'notebook') history[history.length - 1] = route;
  else history.push(route);
};

export const useUI = create<UIState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  route: { name: 'library' },
  tabs: [],
  toasts: [],
  ready: false,
  dirtyTick: 0,

  hydrate: async () => {
    const saved = await prefs.get<Partial<Settings>>(SETTINGS_KEY);
    // Keep user tool choices, but add newly introduced tools to older saved bars.
    let toolbarTools = [...(saved?.toolbar?.tools ?? DEFAULT_SETTINGS.toolbar.tools)];
    const missingTools = (['laser', 'ruler'] as const).filter((id) => !toolbarTools.includes(id));
    if (missingTools.length) {
      const eraserAt = toolbarTools.indexOf('eraser');
      const insertAt = eraserAt >= 0 ? eraserAt + 1 : Math.min(2, toolbarTools.length);
      toolbarTools = [...toolbarTools.slice(0, insertAt), ...missingTools, ...toolbarTools.slice(insertAt)];
    }
    // Older versions stored "ruler" as a tool. The ruler is now an overlay toggle.
    const savedTool = saved?.tool as string | undefined;
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      ...(saved ?? {}),
      tool: savedTool === 'ruler' ? 'pen' : ((saved?.tool ?? DEFAULT_SETTINGS.tool) as Settings['tool']),
      ai: { ...DEFAULT_SETTINGS.ai, ...(saved?.ai ?? {}) },
      sync: { ...DEFAULT_SETTINGS.sync, ...(saved?.sync ?? {}) },
      toolbar: { tools: toolbarTools },
      customColors: {
        pen: Array.isArray(saved?.customColors?.pen) ? saved.customColors.pen : [],
        highlighter: Array.isArray(saved?.customColors?.highlighter) ? saved.customColors.highlighter : [],
      },
      penStyle: saved?.penStyle === 'ballpoint' || saved?.penStyle === 'brush' ? saved.penStyle : 'fountain',
      penPressure: typeof saved?.penPressure === 'number' ? saved.penPressure : DEFAULT_SETTINGS.penPressure,
      penStabilization:
        typeof saved?.penStabilization === 'number' ? saved.penStabilization : DEFAULT_SETTINGS.penStabilization,
      penLineStyle:
        saved?.penLineStyle === 'dashed' || saved?.penLineStyle === 'dotted' ? saved.penLineStyle : 'solid',
      rulerUnit: saved?.rulerUnit === 'in' ? 'in' : 'cm',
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
    if (route.name === 'notebook') {
      const state = get();
      const existing = state.tabs.find((t) => t.notebookId === route.notebookId);
      const pageId = existing?.pageId ?? route.pageId;
      const tabs = existing ? state.tabs : [...state.tabs, { notebookId: route.notebookId, pageId: route.pageId }];
      const nextRoute: Route = { name: 'notebook', notebookId: route.notebookId, pageId };
      if (state.route.name === 'notebook') {
        // Changing notes from inside the tab bar must not stack history entries.
        replaceNotebookHistory(nextRoute);
      } else {
        history.push(nextRoute);
        if (history.length > 30) history = history.slice(-30);
      }
      set({ route: nextRoute, tabs });
      return;
    }
    history.push(route);
    if (history.length > 30) history = history.slice(-30);
    set({ route });
  },

  back: () => {
    history.pop();
    const prev = history[history.length - 1] ?? { name: 'library' };
    set({ route: prev });
  },

  selectTab: (notebookId) => {
    const { tabs, route } = get();
    const tab = tabs.find((t) => t.notebookId === notebookId);
    if (!tab) return;
    if (route.name === 'notebook' && route.notebookId === notebookId) return;
    const nextRoute: Route = { name: 'notebook', notebookId, pageId: tab.pageId };
    replaceNotebookHistory(nextRoute);
    set({ route: nextRoute });
  },

  closeTab: (notebookId) => {
    const { tabs, route } = get();
    const index = tabs.findIndex((t) => t.notebookId === notebookId);
    if (index < 0) return;
    const nextTabs = tabs.filter((t) => t.notebookId !== notebookId);
    const closingActive = route.name === 'notebook' && route.notebookId === notebookId;
    if (!nextTabs.length) {
      set({ tabs: [] });
      if (closingActive) {
        history = [{ name: 'library' }];
        set({ route: { name: 'library' } });
      }
      return;
    }
    if (!closingActive) {
      set({ tabs: nextTabs });
      return;
    }
    const fallback = nextTabs[Math.min(index, nextTabs.length - 1)];
    const nextRoute: Route = { name: 'notebook', notebookId: fallback.notebookId, pageId: fallback.pageId };
    replaceNotebookHistory(nextRoute);
    set({ route: nextRoute, tabs: nextTabs });
  },

  setTabPage: (notebookId, pageId) => {
    const { tabs, route } = get();
    const tab = tabs.find((t) => t.notebookId === notebookId);
    if (!tab || tab.pageId === pageId) return;
    const nextTabs = tabs.map((t) => (t.notebookId === notebookId ? { ...t, pageId } : t));
    if (route.name === 'notebook' && route.notebookId === notebookId) {
      const nextRoute: Route = { ...route, pageId };
      const last = history[history.length - 1];
      if (last?.name === 'notebook' && last.notebookId === notebookId) history[history.length - 1] = nextRoute;
      set({ tabs: nextTabs, route: nextRoute });
    } else {
      set({ tabs: nextTabs });
    }
  },

  goLibrary: () => {
    history = [{ name: 'library' }];
    set({ route: { name: 'library' } });
  },

  pruneTabs: (validNotebookIds) => {
    const { tabs } = get();
    const nextTabs = tabs.filter((t) => validNotebookIds.includes(t.notebookId));
    if (nextTabs.length !== tabs.length) set({ tabs: nextTabs });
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
