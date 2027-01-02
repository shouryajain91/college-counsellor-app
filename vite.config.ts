import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
// @ts-expect-error a plain script
import { toBlack } from './scripts/black-gold/theme.mjs';

/** BLACK=1: the black and gold look (src/lib/look.ts), for its test app only. Without it nothing here runs. */
const BLACK = process.env.BLACK === '1';
const blackGold: Plugin = {
  name: 'black-gold', enforce: 'pre',
  transform(code, id) {
    const file = id.split('?')[0];
    if (/\/src\/(?!black).*\.css$/.test(file)) return toBlack(code);
    if (/\/src\/main\.tsx$/.test(file)) return code.replace("import './styles.css';", "import './styles.css';\nimport './black.css';");
  },
  transformIndexHtml: (html) => html.replace('#4f46e5', '#08090c').replace('</head>', '<style>html,body{background:#08090c}</style></head>'),
};

export default defineConfig({
  base: './',
  // The GitHub build number, so the app knows which update it is running.
  define: {
    __APP_BUILD__: JSON.stringify(process.env.GITHUB_RUN_NUMBER ?? '0'),
    // Staff tools only in a staff copy (STAFF_BUILD=1) and in tests; the students' app is built without them.
    __STAFF__: JSON.stringify(process.env.STAFF_BUILD === '1' || !!process.env.VITEST),
    // The black and gold look (BLACK=1), only in its own preview and test app until it is approved.
    __BLACK__: JSON.stringify(BLACK),
    // A test app built beside the live one (TEST_APP=1): it takes no over-the-air updates from the live app.
    __TEST_APP__: JSON.stringify(process.env.TEST_APP === '1'),
  },
  plugins: [...(BLACK ? [blackGold] : []), react()],
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
  test: { environment: 'node', globals: true },
});
