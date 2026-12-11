import { defineConfig, devices } from "@playwright/test";

/** E2E für die Browser-Version (vorher: MP_BASE_PATH=/materialpilot ./scripts/build-static.sh). */
export default defineConfig({
  testDir: "tests/e2e-static",
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3301/materialpilot/", trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: "node scripts/serve-static.mjs", env: { PORT: "3301", MP_BASE_PATH: "/materialpilot" }, url: "http://localhost:3301/materialpilot/", reuseExistingServer: false },
});
