import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Each test file boots its own in-memory PGlite (~1s); give CI some headroom.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // The schema is declarative: its rules are tested through the database, and the lazy
      // foreign-key callbacks only run inside drizzle-kit.
      exclude: ["src/**/*.test.ts", "src/index.ts", "src/test-utils.ts", "src/schema.ts"],
      reporter: ["text", "html"],
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
    },
  },
});
