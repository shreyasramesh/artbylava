import { defineConfig } from "@playwright/test";

const origin = process.env.TEST_ORIGIN;
export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: origin ?? "http://127.0.0.1:4173",
    channel: "chrome",
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 900 },
  },
  webServer: origin ? undefined : {
    command: "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true
  }
});
