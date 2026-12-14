/** Thin wrapper over Capacitor Preferences with a localStorage fallback (web preview). */
import { Capacitor } from '@capacitor/core';

type PrefsBackend = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
};

let backend: PrefsBackend | null = null;

async function getBackend(): Promise<PrefsBackend> {
  if (backend) return backend;
  if (Capacitor.isNativePlatform()) {
    const { Preferences } = await import('@capacitor/preferences');
    backend = {
      get: async (k) => (await Preferences.get({ key: k })).value,
      set: async (k, v) => {
        await Preferences.set({ key: k, value: v });
      },
      remove: async (k) => {
        await Preferences.remove({ key: k });
      },
    };
  } else {
    backend = {
      get: async (k) => localStorage.getItem(k),
      set: async (k, v) => localStorage.setItem(k, v),
      remove: async (k) => localStorage.removeItem(k),
    };
  }
  return backend;
}

export const prefs = {
  async get<T>(key: string): Promise<T | null> {
    const b = await getBackend();
    const raw = await b.get(key);
    if (raw == null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    const b = await getBackend();
    await b.set(key, JSON.stringify(value));
  },
  async remove(key: string): Promise<void> {
    const b = await getBackend();
    await b.remove(key);
  },
};
