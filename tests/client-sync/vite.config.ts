import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));

// Bundles the real app modules (stores + sync engine) for Node, so the harness
// exercises the same code the mobile app runs, not a copy of it.
export default defineConfig({
  resolve: {
    alias: {
      '@capacitor/core': `${here}capacitor-stub.ts`,
    },
  },
  build: {
    ssr: 'tests/client-sync/main.ts',
    outDir: 'tests/client-sync/dist',
    emptyOutDir: true,
    target: 'node20',
    sourcemap: true,
    rollupOptions: {
      output: { entryFileNames: 'main.mjs' },
    },
  },
  ssr: {
    noExternal: true,
  },
});
