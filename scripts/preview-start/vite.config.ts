// Builds the onboarding preview as one HTML file with everything inside it. NEW_UX=1 builds the CC v2 look.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  define: { __APP_BUILD__: '"0"', __TEST_APP__: 'true', __NEW_UX__: JSON.stringify(process.env.NEW_UX === '1') },
  plugins: [react()],
  build: {
    outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 100_000, modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
