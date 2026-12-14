import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BestNotes is shipped inside a Capacitor shell for Android and iOS.
// The base is "./" so the same bundle works from https://localhost (Android) and
// capacitor://localhost (iOS) file roots.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 4000,
  },
  server: {
    port: 5173,
    host: true,
  },
});
