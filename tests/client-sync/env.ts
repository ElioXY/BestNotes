// Browser stubs so the real app stores and the sync engine run under Node.
// Import this module first: ES modules evaluate imports in order.
import 'fake-indexeddb/auto';

const memory = new Map<string, string>();

const storage = {
  getItem: (key: string) => (memory.has(key) ? memory.get(key)! : null),
  setItem: (key: string, value: string) => {
    memory.set(key, String(value));
  },
  removeItem: (key: string) => {
    memory.delete(key);
  },
  clear: () => memory.clear(),
  key: (index: number) => Array.from(memory.keys())[index] ?? null,
  get length() {
    return memory.size;
  },
};

Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });

const documentElement = {
  setAttribute: () => {},
  removeAttribute: () => {},
  getAttribute: () => null,
  style: {},
};

Object.defineProperty(globalThis, 'document', {
  value: {
    documentElement,
    querySelector: () => null,
    createElement: () => ({ style: {}, click: () => {}, setAttribute: () => {} }),
    addEventListener: () => {},
    removeEventListener: () => {},
  },
  configurable: true,
});
