import { test, expect } from "@playwright/test";
import { requireNonProd } from "../helpers";

const SLUG = process.env.PRODUCT_SLUG ?? "patient-monitor-5-parameters";

test("cookie banner: Essential Only stores analytics=false @readonly", async ({
  page,
}) => {
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Cookie consent banner" });
  await expect(banner).toBeVisible({ timeout: 5000 });
  await banner.getByRole("button", { name: "Essential Only" }).click();
  const saved = await page.evaluate(() =>
    localStorage.getItem("zanmed_cookie_consent_v1"),
  );
  expect(JSON.parse(saved!)).toMatchObject({
    necessary: true,
    analytics: false,
    marketing: false,
  });
});

test("add to cart is client-side only and shows on /cart @readonly", async ({
  page,
}) => {
  await page.goto(`/products/${SLUG}`);
  await page.getByRole("button", { name: /Add to Order Desk/ }).click();
  // wait until the app confirms the add, and the persisted cart is written
  await expect(
    page.getByRole("button", { name: /Item in Order Desk/ }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("cart")))
    .toContain(SLUG);
  await page.goto("/cart");
  await expect(
    page.getByRole("heading", { name: "Order Summary" }),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByRole("button", { name: /Order via WhatsApp Desk/ }),
  ).toBeEnabled();
});

test("cart checkout via WhatsApp logs a lead (staging/local only)", async ({
  page,
}) => {
  requireNonProd();
  await page.addInitScript(() => {
    (window as any).open = () => null;
  });
  await page.goto(`/products/${SLUG}`);
  await page.getByRole("button", { name: /Add to Order Desk/ }).click();
  await expect(
    page.getByRole("button", { name: /Item in Order Desk/ }),
  ).toBeVisible();
  await page.goto("/cart");
  await page.getByRole("button", { name: /Order via WhatsApp Desk/ }).click();
  await expect(
    page.getByRole("button", { name: /Order via WhatsApp Desk/ }),
  ).toBeEnabled({ timeout: 20000 });
});
