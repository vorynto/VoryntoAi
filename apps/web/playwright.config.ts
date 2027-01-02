import { generateKeyPairSync } from "node:crypto";
import { defineConfig } from "@playwright/test";
// Alerts go to a stand-in for Firebase inside phone.spec.ts. The key is made up here each time and opens nothing.
const FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "e2e-alerts", client_email: "e2e@example.test", private_key: generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } }).privateKey, token_uri: "http://127.0.0.1:4012/token" });
/* Needs the local Supabase stack (pnpm db:start) and a build. Never point it at a shared environment: it creates accounts. */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 2, // two files at a time; tests inside a file run in order
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: "http://localhost:3000", screenshot: "only-on-failure" },
  webServer: [
    { command: "pnpm start", url: "http://localhost:3000/api/health", reuseExistingServer: !process.env.CI, timeout: 60_000, env: { WHATSAPP_APP_SECRET: "e2e-whatsapp-app-secret", WHATSAPP_VERIFY_TOKEN: "e2e-whatsapp-verify-token", META_APP_SECRET: "e2e-meta-app-secret", META_VERIFY_TOKEN: "e2e-meta-verify-token", FIREBASE_SERVICE_ACCOUNT, FIREBASE_API_URL: "http://127.0.0.1:4012" } },
    // Replies to "real" numbers go to a stand-in for Meta inside whatsapp.spec.ts, never to the internet.
    // Marketing emails go to the local mail catcher.
    // No AI provider: the suite must never spend money, and posters have to work without one.
    { command: "pnpm --filter @vorynto/worker start", wait: { stdout: /worker\.started/ }, timeout: 30_000, env: { LOCAL_AI_URL: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", WHATSAPP_TOKEN: "e2e-token", WHATSAPP_API_URL: "http://127.0.0.1:4010", META_TOKEN: "e2e-meta-token", META_API_URL: "http://127.0.0.1:4011", MARKETING_SMTP_URL: "smtp://127.0.0.1:25425", MARKETING_EMAIL_FROM: "news@example.test", MARKETING_EMAILS_PER_SECOND: "20" } },
  ],
});
