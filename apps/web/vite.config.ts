import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

import { localSyncServer } from "./vite-sync-server.ts";

const pgliteStub = fileURLToPath(new URL("./src/db/pglite-stub.ts", import.meta.url));

/** Keeps the PGlite runtime out of the main bundle (see src/db/pglite-stub.ts). */
function stubPgliteForDrizzle(): Plugin {
  return {
    name: "fit:stub-pglite-for-drizzle",
    enforce: "pre",
    resolveId(source, importer) {
      if (source === "@electric-sql/pglite" && importer?.includes("drizzle-orm")) return pgliteStub;
      return null;
    },
  };
}

export default defineConfig({
  plugins: [
    stubPgliteForDrizzle(),
    react(),
    tailwindcss(),
    localSyncServer(),
    VitePWA({
      // src/lib/pwa.ts registers the worker and asks before a new version takes over, so an
      // update never reloads the page in the middle of a workout.
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "fit",
        short_name: "fit",
        description: "A local-first strength training log.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        theme_color: "#2563eb",
        background_color: "#ffffff",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // The database runtime (WebAssembly and data, about 15 MB) is precached with the app, so
        // it opens offline right after the first visit.
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,woff2,wasm,data,webmanifest}"],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  // PGlite ships its own WebAssembly and data bundle; pre-bundling breaks the asset URLs.
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
  worker: { format: "es" },
  build: {
    target: "es2022",
    rolldownOptions: {
      output: {
        // Libraries change less often than the app: keep them out of the entry so a release does
        // not make returning visitors download them again. Libraries used only by later pages go
        // to their own files and stay off the first load.
        codeSplitting: { groups: [{ name: "vendor", test: /node_modules/, entriesAware: true }] },
        // The split names list every page that shares the file; a hash is enough.
        chunkFileNames: ({ name }) =>
          name.startsWith("vendor~") ? "assets/vendor-[hash].js" : "assets/[name]-[hash].js",
      },
    },
  },
  server: { port: 3800, strictPort: true },
  preview: { port: 3801, strictPort: true },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test-setup.ts"],
    // Component tests boot a PGlite database each (two for sync tests); leave room when the
    // machine is busy.
    testTimeout: 20_000,
    hookTimeout: 30_000,
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      // Entry points and browser-only wiring (worker, IndexedDB) are covered by the browser tests.
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/test-setup.ts",
        "src/main.tsx",
        "src/db/**",
        "src/vite-env.d.ts",
        "src/lib/pwa.ts",
      ],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
