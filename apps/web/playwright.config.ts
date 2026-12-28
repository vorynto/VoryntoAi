import { defineConfig } from "@playwright/test";
/* Needs the local Supabase stack (pnpm db:start) and a build. Never point it at a shared environment: it creates accounts. */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 2, // one per file; tests inside a file run in order
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: "http://localhost:3000", screenshot: "only-on-failure" },
  webServer: { command: "pnpm start", url: "http://localhost:3000/api/health", reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
