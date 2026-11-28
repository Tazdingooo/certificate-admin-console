import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The React client lives in ./client. `vite build` emits into ./dist, which the
// Express server serves as static assets.
export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
