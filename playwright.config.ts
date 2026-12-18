import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testMatch: "**/browser.spec.ts",
  timeout: 60000,
  workers: 1,
  use: {
    launchOptions: {
      executablePath: existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : undefined,
    },
    permissions: ["clipboard-read", "clipboard-write"],
    baseURL: process.env.EMBER_TEST_BASE || "https://ember.test",
    reducedMotion: "reduce",
  },
});
