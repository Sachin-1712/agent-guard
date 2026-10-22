import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  use: {
    ...devices["Desktop Chrome"],
    channel: "chrome",
    baseURL: "http://127.0.0.1:3003",
    viewport: { width: 1360, height: 1000 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --webpack --hostname 127.0.0.1 --port 3003",
    url: "http://127.0.0.1:3003/finance",
    reuseExistingServer: false,
    timeout: 120000,
    // E2E can never use payment/model services or a configured Supabase account.
    env: {
      WATCHPACK_POLLING: "true",
      ENABLE_LIVE_DEMO: "false",
      NEBIUS_API_KEY: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    },
  },
});
