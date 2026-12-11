import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  // The GitHub build number, so the app knows which update it is running.
  define: { __APP_BUILD__: JSON.stringify(process.env.GITHUB_RUN_NUMBER ?? '0') },
  plugins: [react()],
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
  test: { environment: 'node', globals: true },
});
