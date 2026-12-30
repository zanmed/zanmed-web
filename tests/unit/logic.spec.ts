import { test, expect } from "@playwright/test";
import {
  buildWhatsAppLink, buildCartWhatsAppMessage, buildProductWhatsAppMessage, SITE,
} from "@/lib/constants";
import { buildProductJsonLd } from "@/lib/structured-data";
import { toPlainText } from "@/lib/utils";

test("buildWhatsAppLink encodes text and uses the site number", () => {
  const url = buildWhatsAppLink("Hello & welcome\nline2");
  expect(url).toBe(`https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent("Hello & welcome\nline2")}`);
});

test("cart message totals quantity x price", () => {
  const msg = buildCartWhatsAppMessage([
    { name: "A", slug: "a", price: 1000, quantity: 2 },
    { name: "B", slug: "b", price: 500, quantity: 1 },
  ]);
  expect(msg).toContain("Total: KES 2,500");
  expect(msg).toContain("A x2");
});

test("product message contains canonical product URL", () => {
  expect(buildProductWhatsAppMessage({ name: "X", slug: "x", price: 10 })).toContain(`${SITE.siteUrl}/products/x`);
});

const base = { slug: "p", name: "P", description: "<p>d</p>", image: "i", gallery: [], inStock: true, condition: "NEW" as const };

test("quote-only product has no offer (no fake price)", () => {
  expect(buildProductJsonLd({ ...base, price: null })).not.toHaveProperty("offers");
});
test("condition + availability map correctly", () => {
  const ld: any = buildProductJsonLd({ ...base, price: 100, inStock: false, condition: "REFURBISHED" });
  expect(ld.offers.itemCondition).toContain("RefurbishedCondition");
  expect(ld.offers.availability).toContain("OutOfStock");
});
test("toPlainText strips tags and truncates", () => {
  expect(toPlainText("<p>Hello <b>world</b></p>")).toBe("Hello world");
  expect(toPlainText("x".repeat(300), 50).length).toBeLessThanOrEqual(50);
});
