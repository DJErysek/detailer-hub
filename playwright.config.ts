// End-to-end tests: a real browser clicks through the built app.
// Run with `npm run build` and then `npm run test:e2e` (see README).
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "e2e",
  // One browser at a time: the tests share one demo database.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // No retries: the demo data is rebuilt only when the server starts.
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    // The studio uses the app on a phone, in Polish.
    ...devices["Pixel 7"],
    locale: "pl-PL",
    timezoneId: "Europe/Warsaw",
    // On a computer: the Chrome that is already installed (nothing to
    // download). In CI: the Chromium that Playwright installs.
    channel: process.env.CI ? undefined : "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node e2e/server.mjs",
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
