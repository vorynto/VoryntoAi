import { defineConfig } from "vitest/config";
export default defineConfig({ test: { root: __dirname, include: ["**/*.test.ts"], testTimeout: 20_000, hookTimeout: 20_000 } });
