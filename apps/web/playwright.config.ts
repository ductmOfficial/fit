import { defineConfig, devices } from "@playwright/test";

const PORT = 3801;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // Each test opens its own PGlite database in a fresh browser context: about 15 MB of
  // WebAssembly to compile and the migrations to run, which takes several seconds on a CI runner.
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    // CI uses the Chrome that the runner image ships; locally, Playwright's Chromium unless
    // CHROME_PATH points at an installed Chrome.
    ...(process.env.CHROME_PATH && { launchOptions: { executablePath: process.env.CHROME_PATH } }),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  // Serves the production build; `pnpm build` first.
  webServer: {
    command: "pnpm preview",
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: false,
  },
});
