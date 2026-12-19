import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// BestNotes is shipped inside a Capacitor shell for Android and iOS.
// The base is "./" so the same bundle works from https://localhost (Android) and
// capacitor://localhost (iOS) file roots.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  // Optional dev-only proxy: set BESTNOTES_DEV_PROXY=http://127.0.0.1:8080 to send
  // /api requests from the Vite origin to a local sync server (handy for remote previews).
  const devProxy = env.BESTNOTES_DEV_PROXY;

  return {
    base: './',
    plugins: [react()],
    build: {
      target: 'es2020',
      outDir: 'dist',
      sourcemap: false,
      chunkSizeWarningLimit: 4000,
      rollupOptions: {
        input: {
          main: 'index.html',
          sync: 'sync.html',
        },
      },
    },
    server: {
      port: 5173,
      host: true,
      proxy: devProxy
        ? {
            '/api': { target: devProxy, changeOrigin: true },
          }
        : undefined,
    },
  };
});
