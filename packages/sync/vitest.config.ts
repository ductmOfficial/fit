import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Server tests boot a PGlite database for the server and one per client; leave room on a
    // busy runner.
    hookTimeout: 30_000,
    coverage: {
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts"],
      thresholds: { lines: 95, functions: 95, branches: 95, statements: 95 },
    },
  },
});
