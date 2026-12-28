// Writes apps/web/.env.local from the running local Supabase stack. Local development only.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

const target = new URL("../apps/web/.env.local", import.meta.url);
if (existsSync(target) && !process.argv.includes("--force")) {
  console.log("apps/web/.env.local already exists. Re-run with --force to replace it.");
  process.exit(0);
}
const out = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const s = JSON.parse(out.slice(out.indexOf("{")));
const secret = () => randomBytes(32).toString("hex");
writeFileSync(target, `APP_ENV=development
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}
SUPABASE_SECRET_KEY=${s.SECRET_KEY}
PAYMENT_PROVIDER=sandbox
SANDBOX_WEBHOOK_SECRET=${secret()}
CRON_SECRET=${secret()}
SMTP_URL=smtp://127.0.0.1:25425
EMAIL_FROM="Vorynto AI <no-reply@localhost>"
`);
console.log("Wrote apps/web/.env.local");
