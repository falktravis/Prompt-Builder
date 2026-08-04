/**
 * Vitest configuration
 *
 * `jsdom` is the default environment because most suites render React. The
 * API-route and DB suites opt out with a `@vitest-environment node` docblock —
 * they need better-sqlite3 and would otherwise pay the jsdom cost for nothing.
 */
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Resolves the `@/*` alias from tsconfig.json, so tests import exactly what
  // the app imports
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    // better-sqlite3 is a native module; leave it to Node's own resolver
    server: {
      deps: {
        external: [/better-sqlite3/],
      },
    },
  },
});
