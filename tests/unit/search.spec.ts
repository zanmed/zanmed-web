import { test, expect } from "@playwright/test";
import {
  MAX_QUERY_LENGTH,
  normalizeQuery,
  searchHref,
  truncate,
} from "@/lib/admin-search";
import { canRead } from "@/lib/auth/can-read";

test.describe("dashboard search: permissions", () => {
  test("admin and staff can read every searchable resource", () => {
    for (const role of ["admin", "staff"]) {
      for (const r of ["product", "category", "collection", "whatsAppOrder", "blog"]) {
        expect(canRead(role, r), `${role}:${r}`).toBe(true);
      }
    }
  });
  test("writer can only read blogs (never customer leads)", () => {
    expect(canRead("writer", "blog")).toBe(true);
    for (const r of ["product", "category", "collection", "whatsAppOrder"]) {
      expect(canRead("writer", r), r).toBe(false);
    }
  });
  test("unknown / missing roles and resources get nothing", () => {
    expect(canRead(undefined, "blog")).toBe(false);
    expect(canRead("", "blog")).toBe(false);
    expect(canRead("superuser", "blog")).toBe(false);
    expect(canRead("admin", "nope")).toBe(false);
    expect(canRead("__proto__", "blog")).toBe(false);
  });
});

test.describe("dashboard search: query + links", () => {
  test("normalizeQuery trims, collapses spaces, caps length, rejects non-strings", () => {
    expect(normalizeQuery("  patient    monitor ")).toBe("patient monitor");
    expect(normalizeQuery("x".repeat(500)).length).toBe(MAX_QUERY_LENGTH);
    for (const bad of [undefined, null, 42, {}, []]) expect(normalizeQuery(bad)).toBe("");
  });
  test("product results open the [slug]/edit route, blogs the [id]/edit route", () => {
    expect(searchHref.product("patient-monitor-5-parameters")).toBe(
      "/admin/products/patient-monitor-5-parameters/edit",
    );
    expect(searchHref.blog("clx123")).toBe("/admin/blogs/clx123/edit");
  });
  test("hrefs are encoded so a odd slug cannot change the path", () => {
    expect(searchHref.product("a/b?c")).toBe("/admin/products/a%2Fb%3Fc/edit");
  });
  test("truncate", () => {
    expect(truncate(null, 10)).toBe("");
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("x".repeat(100), 10).length).toBe(10);
  });
});
