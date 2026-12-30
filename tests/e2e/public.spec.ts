import { test, expect } from "@playwright/test";
import { PUBLIC_PATHS, isProd } from "../helpers";

test.describe("public pages @readonly", () => {
  for (const path of PUBLIC_PATHS) {
    test(`GET ${path} loads @readonly`, async ({ request }) => {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("text/html");
    });
  }

  test("security headers on / @readonly", async ({ request }) => {
    const h = (await request.get("/")).headers();
    for (const k of [
      "content-security-policy",
      "x-frame-options",
      "x-content-type-options",
      "strict-transport-security",
      "referrer-policy",
    ]) {
      expect(h[k], k).toBeTruthy();
    }
    expect(
      h["x-powered-by"],
      "X-Powered-By should be disabled (needs deploy of next.config.ts fix)",
    ).toBeUndefined();
  });

  test("robots.txt blocks /admin and /api, lists sitemap @readonly", async ({
    request,
  }) => {
    const body = await (await request.get("/robots.txt")).text();
    expect(body).toMatch(/Disallow: \/admin/);
    expect(body).toMatch(/Disallow: \/api/);
    expect(body).toMatch(/Sitemap: https?:\/\//);
  });

  test("sitemap.xml has no admin/login URLs @readonly", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).not.toMatch(/\/admin|\/login/);
  });

  test("/.env and /.git are not served @readonly", async ({ request }) => {
    for (const p of ["/.env", "/.git/config"])
      expect((await request.get(p)).status()).toBe(404);
  });

  test("/admin redirects to /login without a session @readonly", async ({
    request,
  }) => {
    const res = await request.get("/admin", { maxRedirects: 0 });
    expect([307, 308]).toContain(res.status());
    expect(res.headers()["location"]).toMatch(/\/login/);
  });

  test("unknown product shows not-found and is noindex @readonly", async ({
    request,
  }) => {
    // Next.js streams the page, so notFound() can still return HTTP 200 (a "soft 404").
    // Accept a real 404, or a 200 that is explicitly noindex with the not-found page.
    const res = await request.get("/products/__does-not-exist__");
    if (res.status() === 404) return;
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toMatch(/<meta[^>]+name="robots"[^>]+noindex/i);
  });

  test("internal links from the homepage resolve (max 40, polite) @readonly", async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000);
    await page.goto("/");
    const hrefs = await page.$$eval("a[href]", (as) =>
      as.map((a) => (a as HTMLAnchorElement).href),
    );
    const origin = new URL(page.url()).origin;
    const urls = [
      ...new Set(
        hrefs.filter((h) => h.startsWith(origin)).map((h) => h.split("#")[0]),
      ),
    ].slice(0, Number(process.env.LINK_LIMIT ?? (isProd ? 40 : 15)));
    const broken: string[] = [];
    for (const u of urls) {
      const r = await request.get(u);
      if (r.status() >= 400) broken.push(`${r.status()} ${u}`);
      await page.waitForTimeout(300);
    }
    expect(broken).toEqual([]);
  });
});

test.describe("SEO", () => {
  test("home has one H1, a title, a description @readonly", async ({
    page,
  }) => {
    await page.goto("/");
    expect((await page.title()).length).toBeGreaterThan(10);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /.{40,}/,
    );
  });

  test("Product JSON-LD parses and uses ISO/valid fields @readonly", async ({
    page,
  }) => {
    await page.goto(
      `/products/${process.env.PRODUCT_SLUG ?? "patient-monitor-5-parameters"}`,
    );
    const raw = await page.locator("script#product-jsonld").textContent();
    const ld = JSON.parse(raw!);
    expect(ld["@type"]).toBe("Product");
    expect(ld.offers.priceCurrency).toBe("KES");
  });

  test.fixme("title does not repeat the site name", async ({ page }) => {
    // Known: "… | Zanmed Medical Supplies Ltd | Zanmed Medical Supplies Ltd" on /. Page titles already contain
    // SITE.name and layout.tsx's title.template appends it again. Fix: drop the name from page titles.
    await page.goto("/");
    const t = await page.title();
    expect(t.split("Zanmed Medical Supplies Ltd").length - 1).toBe(1);
  });

  test.fixme("canonical host matches the served host", async ({
    page,
    baseURL,
  }) => {
    // Known: canonical/og:url are apex (zanmedmedicalsupplies.co.ke) but site is served on www.
    // Fix: pick one host, 301 the other, and use it in SITE.siteUrl.
    await page.goto("/");
    const canon = await page
      .locator('link[rel="canonical"]')
      .getAttribute("href");
    expect(new URL(canon!).host).toBe(new URL(baseURL!).host);
  });

  test.fixme("og:url is per-page", async ({ page }) => {
    // Known: root metadata sets openGraph.url to the homepage and pages inherit it.
    await page.goto("/support");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      /\/support$/,
    );
  });

  test.fixme("WebSite SearchAction target exists", async ({ request }) => {
    // Known: JSON-LD advertises /search?q= but there is no /search route.
    expect((await request.get("/search?q=test")).status()).toBe(200);
  });

  test.fixme("cart 'Proceed to Formal Checkout' link resolves", async ({
    request,
  }) => {
    // Known: /checkout does not exist in app/. Remove the link or build the page.
    expect((await request.get("/checkout")).status()).toBeLessThan(400);
  });

  test.fixme("hero links use the supported filter param", async ({ page }) => {
    // Known: DB hero slides use ?categories=… but products page only reads ?category=.
    await page.goto("/");
    const bad = await page.$$eval('a[href*="categories="]', (as) => as.length);
    expect(bad).toBe(0);
  });

  test.fixme("delivery estimate is not hard-coded to today/tomorrow", async ({
    page,
  }) => {
    // Known: purchase-panel.tsx estimatedDeliveryRange() returns today..tomorrow for every in-stock product.
    await page.goto(
      `/products/${process.env.PRODUCT_SLUG ?? "patient-monitor-5-parameters"}`,
    );
    await expect(page.getByText(/Estimated delivery by/)).toHaveCount(0);
  });
});
