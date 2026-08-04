/**
 * Global test setup
 *
 * jest-dom matchers are only meaningful under jsdom, so they are loaded lazily
 * — the node-environment suites (API routes, DB) import this file too.
 */
if (typeof document !== 'undefined') {
  await import('@testing-library/jest-dom/vitest');
}

export {};
