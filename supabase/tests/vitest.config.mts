import { defineConfig } from "vitest/config";
// Files run one at a time: they share one local database, and the job queue is global.
export default defineConfig({ test: { root: __dirname, include: ["**/*.test.ts"], fileParallelism: false, testTimeout: 20_000, hookTimeout: 20_000 } });
