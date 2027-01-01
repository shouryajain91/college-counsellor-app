// Builds the black and gold preview as one HTML file with everything inside it. Students' builds never set __BLACK__.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
// @ts-expect-error a plain script
import { toBlack } from '../black-gold/theme.mjs';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  define: { __APP_BUILD__: '"0"', __TEST_APP__: 'true', __BLACK__: 'true', __STAFF__: 'false' },
  plugins: [{ name: 'black-gold', enforce: 'pre', transform: (code: string, id: string) => (/\/src\/(?!black).*\.css$/.test(id.split('?')[0]) ? toBlack(code) : null) }, react()],
  build: {
    target: 'es2022', outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 100_000, modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
