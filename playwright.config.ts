import { defineConfig } from "@playwright/test";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const PROD_HOSTS = (process.env.PROD_HOSTS ?? "zanmedmedicalsupplies.co.ke")
  .split(",")
  .map((h) => h.trim());

export const isProd = PROD_HOSTS.includes(
  new URL(BASE_URL).hostname.replace(/^www\./, ""),
);

// Guard: the full suite must never run against production.
if (isProd && (process.env.ALLOW_ACTIVE || process.env.E2E_ADMIN_EMAIL)) {
  throw new Error(
    `Refusing to run active tests against production (${BASE_URL}). ` +
      "Unset ALLOW_ACTIVE / E2E_* credentials, or point BASE_URL at local/staging.",
  );
}

export default defineConfig({
  // On production only tests tagged @readonly are ever selected.
  grep: isProd ? /@readonly/ : undefined,
  fullyParallel: false,
  workers: 1, // one at a time: a cold `next dev` compiles routes on demand and chokes under parallel load
  retries: 0,
  // a cold `next dev` compiles each route on first hit, which can take 30s+
  timeout: isProd ? 30_000 : 120_000,
  tsconfig: "./tests/tsconfig.json",
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "unit", testDir: "./tests/unit" },
    { name: "e2e", testDir: "./tests/e2e" },
  ],
});
