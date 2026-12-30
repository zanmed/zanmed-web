import { test } from "@playwright/test";
import { isProd } from "../playwright.config";

export { isProd };

/** Call at the top of any test that writes data or logs in. */
export function requireNonProd() {
  test.skip(isProd, "Active test: never runs against production");
  test.skip(
    !process.env.ALLOW_ACTIVE,
    "Set ALLOW_ACTIVE=1 (local/staging only)",
  );
}

export const PUBLIC_PATHS = [
  "/",
  "/products",
  "/collections",
  "/categories",
  "/blogs",
  "/about",
  "/contact",
  "/support",
  "/terms",
  "/privacy",
  "/sitemap",
  "/deals",
  "/cart",
];
