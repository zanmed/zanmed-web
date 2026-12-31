import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Guard against re-introducing short cache lifetimes. Every short lifetime means
// every page that uses that data is re-rendered and re-written to Vercel's ISR cache
// that often, which is what exhausted the free-plan ISR/CPU/transfer limits.

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(join(dir, e.name))
      : /\.(ts|tsx)$/.test(e.name)
        ? [join(dir, e.name)]
        : [],
  );
}

const profiles = (path: string) =>
  [...readFileSync(path, "utf8").matchAll(/cacheLife\("([a-z]+)"\)/g)].map(
    (m) => m[1],
  );

test("catalogue and layout data are cached for at least a day", () => {
  const offenders: string[] = [];
  for (const f of [...files("lib/data"), ...files("components/site")]) {
    if (f.replace(/\\/g, "/").endsWith("lib/data/whatsapp-orders.ts")) continue;
    for (const p of profiles(f)) {
      if (!["days", "weeks", "max"].includes(p)) offenders.push(`${f}: ${p}`);
    }
  }
  expect(offenders).toEqual([]);
});

test("whatsapp leads stay short-lived (new leads never invalidate this cache)", () => {
  const p = profiles("lib/data/whatsapp-orders.ts");
  expect(p.length).toBeGreaterThan(0);
  for (const x of p) expect(["seconds", "minutes"]).toContain(x);
});
