// Builds the new-look preview as one HTML file with everything inside it.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  define: { __APP_BUILD__: '"0"', __NEW_UX__: 'true', __TEST_APP__: 'true' },
  plugins: [react()],
  build: {
    outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 100_000, modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
