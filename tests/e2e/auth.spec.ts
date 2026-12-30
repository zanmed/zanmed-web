import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { requireNonProd } from "../helpers";

const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;

async function waitForLogin(page: Page) {
  const error = page.getByText(
    /Invalid email or password|Too many attempts|suspended|Couldn't reach the server/,
  );
  await Promise.race([
    page.waitForURL(/\/admin/, { timeout: 90_000, waitUntil: "commit" }),
    error
      .first()
      .waitFor({ timeout: 90_000 })
      .then(async () => {
        throw new Error(`Login failed: "${await error.first().innerText()}"`);
      }),
  ]);
}

async function submitLogin(page: Page) {
  await page.locator('input[type="email"]').fill(email!);
  await page.locator('input[type="password"]').fill(password!);
  await page.getByRole("button", { name: /Enter workspace/ }).click();
  await waitForLogin(page);
}

test("upload-auth rejects anonymous callers (staging/local only)", async ({
  request,
}) => {
  requireNonProd();
  expect(
    (await request.get("/api/upload-auth?resource=product")).status(),
  ).toBe(401);
});

// ONE login for the whole group: sign-in is rate limited to 5 attempts per 15 minutes per IP,
// so logging in per test would lock the suite out of its own app.
test.describe("admin session (staging/local only)", () => {
  test.describe.configure({ mode: "serial", timeout: 180_000 });

  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    requireNonProd();
    test.skip(
      !email || !password,
      "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set",
    );
    context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    page = await context.newPage();
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("login ignores an off-site callbackUrl", async () => {
    await page.goto("/login?callbackUrl=https://example.org/phish");
    await submitLogin(page);
    expect(new URL(page.url()).origin).not.toBe("https://example.org");
    expect(new URL(page.url()).pathname).toMatch(/^\/admin/);
  });

  test("dashboard search finds a product and opens its edit page", async () => {
    await page.goto("/admin/products", { timeout: 120_000 });
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("combobox").fill("patient monitor");
    const option = page
      .getByRole("option", { name: /Patient Monitor/i })
      .first();
    await expect(option).toBeVisible({ timeout: 30_000 });
    await option.click();
    await page.waitForURL(/\/admin\/products\/[^/]+\/edit$/, {
      timeout: 60_000,
    });
    await expect(page.getByText("This page could not be found.")).toHaveCount(
      0,
    );
  });

  for (const path of [
    "/admin/users",
    "/admin/whatsapp-orders",
    "/admin/products",
    "/admin/blogs",
    "/admin/categories",
    "/admin/collections",
    "/admin/hero-slides",
  ]) {
    test(`admin can open ${path}`, async () => {
      await page.goto(path, { timeout: 120_000 });
      expect(new URL(page.url()).pathname).toBe(path);
    });
  }
});
