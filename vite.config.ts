import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  // The GitHub build number, so the app knows which update it is running.
  define: {
    __APP_BUILD__: JSON.stringify(process.env.GITHUB_RUN_NUMBER ?? '0'),
    // Staff tools only in a staff copy (STAFF_BUILD=1) and in tests; the students' app is built without them.
    __STAFF__: JSON.stringify(process.env.STAFF_BUILD === '1' || !!process.env.VITEST),
    // A test app built beside the live one (TEST_APP=1): it takes no over-the-air updates from the live app.
    // The black and gold look (BLACK=1), only in its own preview until it is approved.
    __BLACK__: JSON.stringify(process.env.BLACK === '1'),
    __TEST_APP__: JSON.stringify(process.env.TEST_APP === '1'),
  },
  plugins: [react()],
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
  test: { environment: 'node', globals: true },
});
