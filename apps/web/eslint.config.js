import vite from "@repo/eslint-config/vite";
import { defineConfig } from "eslint/config";
import globals from "globals";

export default defineConfig(vite, {
  // Playwright specs, the API, scripts and the config run in Node.
  files: ["e2e/**/*.ts", "api/**/*.ts", "scripts/**/*.ts", "*.config.ts", "vite-sync-server.ts"],
  languageOptions: { globals: globals.node },
});
