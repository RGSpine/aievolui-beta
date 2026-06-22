import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_EVOLUTION_BASE_URL?.trim() || "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 120_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "test-fixtures/playwright-report" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "setup",
      testMatch: /evolution-auth\.setup\.ts/,
    },
    {
      name: "chromium",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: "test-fixtures/evolution-e2e-auth.json",
      },
    },
    {
      name: "webkit-mobile",
      dependencies: ["setup"],
      use: {
        ...devices["iPhone 13"],
        storageState: "test-fixtures/evolution-e2e-auth.json",
      },
    },
  ],
});
