import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SITE, FAQ_ITEMS } from "@/lib/constants";
import { BUSINESS } from "@/lib/llms-config";

const support = readFileSync("app/(storefront)/support/page.tsx", "utf8");

test.fixme("return window is the same on every page", () => {
  // Known contradiction: constants FAQ says 30 days, /support says 14 days, Terms say nothing.
  // Fix: one RETURN_WINDOW_DAYS constant used by FAQ_ITEMS, support page and Terms.
  const faq = FAQ_ITEMS.find((f) => /return policy/i.test(f.q))!.a.match(/(\d+) days/)![1];
  const sup = support.match(/within (\d+) days of delivery/)![1];
  expect(faq).toBe(sup);
});

test.fixme("contact email is identical in SITE and llms-config", () => {
  // Known: yahoo.com in SITE vs gmail.com in llms-config. Pick one and import it.
  expect(BUSINESS.email).toBe(SITE.email);
});

test.fixme("street address is identical everywhere", () => {
  // Known: "Scorpio ... Munyu Rd" (SITE), "Scorpion ... Munyu Road" (llms) and "Revlon Plaza, Biashara Street" (FAQ).
  expect(BUSINESS.address).toBe(SITE.address);
  const how = FAQ_ITEMS.find((f) => /order from/i.test(f.q))!.a;
  expect(how).not.toMatch(/Revlon Plaza/);
});

test.fixme("payment methods listed in copy match footer badges", () => {
  // Footer shows a VISA badge; Terms/FAQ/Support list only M-Pesa, bank transfer, cash.
  const footer = readFileSync("components/site/Footer.tsx", "utf8");
  expect(/visa/i.test(footer)).toBe(false);
});

test.fixme("no unconditional absolute certification claims", () => {
  // "ISO-certified", "PPB approved/compliant" appear as facts. Needs certificates on file, or soften wording.
  expect(support).not.toMatch(/ISO-certified, and compliant/);
});

test.fixme("analytics are denied by default until consent", () => {
  // Privacy page says opt-in / Consent Mode v2, but no gtag('consent','default',{...denied}) exists.
  const layout = readFileSync("app/(storefront)/layout.tsx", "utf8");
  expect(layout).toMatch(/consent['"],\s*['"]default/);
});
