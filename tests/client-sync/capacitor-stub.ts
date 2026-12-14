// The harness is not a native shell: always use the web (localStorage) path.
export const Capacitor = {
  isNativePlatform: () => false,
  getPlatform: () => 'web',
  isPluginAvailable: () => false,
};

export class WebPlugin {
  constructor(..._args: unknown[]) {}
  async addListener() {
    return { remove: async () => {} };
  }
  async removeAllListeners() {}
  async notifyListeners() {}
}

export function registerPlugin(_name: string, _config?: unknown) {
  return {
    async get() {
      return { value: null };
    },
    async set() {},
    async remove() {},
    async configure() {},
  };
}

export default { Capacitor, registerPlugin };
