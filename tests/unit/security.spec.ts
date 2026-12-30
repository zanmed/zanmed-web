import { test, expect } from "@playwright/test";
import { NextRequest } from "next/server";
import { sanitizeHtml } from "@/lib/sanitize";
import { safeInternalPath } from "@/lib/safe-redirect";
import { jsonLdString } from "@/lib/json-ld";
import { admin, staff, writer } from "@/lib/auth/permissions";
import {
  fallbackAuthRateLimiter,
  fallbackWhatsappLogRateLimiter,
} from "@/lib/rate-limit";
import proxy from "../../proxy";

test.describe("sanitizeHtml", () => {
  test("strips scripts, handlers and javascript: URLs", () => {
    const out = sanitizeHtml(
      '<p onclick="x()">a</p><script>alert(1)</script><a href="javascript:alert(1)">l</a><img src="x" onerror="alert(1)">',
    );
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/i);
  });
  test("blocks http and data images, keeps https", () => {
    expect(sanitizeHtml('<img src="http://a.test/x.png">')).not.toContain("src=");
    expect(sanitizeHtml('<img src="data:image/png;base64,AAAA">')).not.toContain("src=");
    expect(sanitizeHtml('<img src="https://a.test/x.png">')).toContain("https://a.test/x.png");
  });
  test("adds rel=noopener to target=_blank links", () => {
    expect(sanitizeHtml('<a href="https://a.test" target="_blank">x</a>')).toContain("noopener");
  });
});

test.describe("safeInternalPath", () => {
  for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "/login", "", "/admin\n//x"]) {
    test(`rejects ${JSON.stringify(bad)}`, () => {
      expect(safeInternalPath(bad)).toBe("/admin");
    });
  }
  test("keeps admin paths and query", () => {
    expect(safeInternalPath("/admin/products?x=1")).toBe("/admin/products?x=1");
  });
  test("null falls back", () => expect(safeInternalPath(null)).toBe("/admin"));
});

test("jsonLdString cannot close the script tag", () => {
  const s = jsonLdString({ name: "</script><script>alert(1)</script>" });
  expect(s).not.toContain("</script>");
  expect(JSON.parse(s).name).toContain("</script>");
});

test.describe("permission matrix", () => {
  test("writer: blog only", () => {
    expect(Object.keys(writer.statements)).toEqual(["blog"]);
    expect(writer.statements.blog).not.toContain("delete");
  });
  test("staff: no user management, cannot delete blogs", () => {
    const s = staff.statements as Record<string, readonly string[]>;
    expect(s.user).toBeUndefined();
    expect(s.blog).not.toContain("delete");
    expect(s.whatsAppOrder).toContain("read");
  });
  test("admin: has user + set-role + ban", () => {
    const a = admin.statements as Record<string, readonly string[]>;
    expect(a.user).toEqual(expect.arrayContaining(["create", "set-role", "ban"]));
  });
});

test.describe("fallback rate limiter", () => {
  test("blocks after max and keys are independent", async () => {
    const key = `t-${Date.now()}`;
    for (let i = 0; i < 5; i++) expect((await fallbackAuthRateLimiter.limit(key)).success).toBe(true);
    expect((await fallbackAuthRateLimiter.limit(key)).success).toBe(false);
    expect((await fallbackAuthRateLimiter.limit(key + "-other")).success).toBe(true);
  });
  test("wa-log limiter: 20 per window", async () => {
    const key = `w-${Date.now()}`;
    for (let i = 0; i < 20; i++) await fallbackWhatsappLogRateLimiter.limit(key);
    expect((await fallbackWhatsappLogRateLimiter.limit(key)).success).toBe(false);
  });
});

test.describe("proxy (middleware)", () => {
  test("/.env and /.git are 404", async () => {
    for (const p of ["/.env", "/.env.local", "/.git/config"]) {
      const res = await proxy(new NextRequest(`http://localhost:3000${p}`));
      expect(res.status).toBe(404);
    }
  });
  test("/admin without session cookie redirects to /login with callbackUrl", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/admin/products"));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("callbackUrl")).toBe("/admin/products");
  });
  test("sets security headers", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/about"));
    for (const h of ["content-security-policy", "x-frame-options", "x-content-type-options", "strict-transport-security", "referrer-policy", "permissions-policy"]) {
      expect(res.headers.get(h), h).toBeTruthy();
    }
  });
  test("admin CSP uses a nonce", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/admin", { headers: { cookie: "better-auth.session_token=x" } }));
    expect(res.headers.get("content-security-policy")).toMatch(/nonce-/);
  });
  test.fixme("storefront CSP must not allow 'unsafe-inline' scripts", async () => {
    // Known, unfixed: non-dynamic routes get nonce=null so script-src falls back to 'unsafe-inline'.
    // Fix: render pages dynamically (or use hash-based CSP) so every route gets a nonce.
    const res = await proxy(new NextRequest("http://localhost:3000/about"));
    expect(res.headers.get("content-security-policy")).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });
});
