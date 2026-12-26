// Runs dump-dates.ts the way the app's tests run, so it reads the app's own TypeScript and data. Used by run.mjs only.
import { defineConfig, mergeConfig } from 'vitest/config';
import base from '../../vite.config';

export default mergeConfig(base, defineConfig({
  test: { include: ['scripts/persona-test/dump-dates.ts'], passWithNoTests: false },
}));
