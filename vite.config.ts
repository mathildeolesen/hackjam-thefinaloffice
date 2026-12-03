import { defineConfig } from 'vite';

// base './' so the build also works from a sub-path such as GitHub Pages.
export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: false },
  build: { chunkSizeWarningLimit: 2500 },
});
