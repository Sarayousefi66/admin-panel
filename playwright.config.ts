import { defineConfig } from "@playwright/test";

const baseURL = (
  process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

export default defineConfig({
  testDir: "./tests/accessibility",

  fullyParallel: false,

  workers: 1,
  forbidOnly: Boolean(process.env.CI),

  retries: process.env.CI ? 2 : 0,

  reporter: "list",

  timeout: 30_000,

  expect: {
    timeout: 5_000,
  },

  use: {
    baseURL,

    // Use the Google Chrome already installed on Windows.
    channel: "chrome",

    headless: true,

    viewport: {
      width: 1440,
      height: 900,
    },

    screenshot: "only-on-failure",

    trace: "retain-on-failure",
  },

  webServer: {
    command: "pnpm dev",

    url: `${baseURL}/en/login`,

    reuseExistingServer: !process.env.CI,

    timeout: 120_000,
  },
});