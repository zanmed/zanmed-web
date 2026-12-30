"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { requireDashboardSession } from "@/lib/auth/require-dashboard-user";
import type { PermissionMap } from "@/lib/auth/require-permission";

export type SearchResultType =
  | "product"
  | "category"
  | "brand"
  | "collection"
  | "whatsapp-order"
  | "blog";

export interface SearchResult {
  id: string;
  type: SearchResultType;
  title: string;
  subtitle: string;
  href: string;
}

const MAX_QUERY_LENGTH = 100;

async function roleCan(
  role: "admin" | "staff" | "writer",
  permissions: PermissionMap,
): Promise<boolean> {
  const result = await auth.api.userHasPermission({
    body: { role, permissions },
  });
  return result.success;
}

// Server actions are public POST endpoints, so the check has to live here and
// not only in the admin layout. Each result type also needs its own "read"
// permission (a writer must not see customer names or phone numbers).
export async function globalSearch(rawQuery: string): Promise<SearchResult[]> {
  if (typeof rawQuery !== "string") return [];

  let role: "admin" | "staff" | "writer";
  try {
    ({ role } = await requireDashboardSession());
  } catch {
    return [];
  }

  const query = rawQuery.trim().slice(0, MAX_QUERY_LENGTH);
  if (query.length < 2) return [];

  const [canProduct, canCategory, canCollection, canOrder, canBlog] =
    await Promise.all([
      roleCan(role, { product: ["read"] }),
      roleCan(role, { category: ["read"] }),
      roleCan(role, { collection: ["read"] }),
      roleCan(role, { whatsAppOrder: ["read"] }),
      roleCan(role, { blog: ["read"] }),
    ]);

  const [products, categories, collections, whatsAppOrders, blogs] =
    await Promise.all([
      canProduct
        ? prisma.product.findMany({
            where: {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { slug: { contains: query, mode: "insensitive" } },
              ],
            },
            take: 5,
            orderBy: { updatedAt: "desc" },
          })
        : Promise.resolve([]),
      canCategory
        ? prisma.category.findMany({
            where: {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { slug: { contains: query, mode: "insensitive" } },
              ],
            },
            include: { parent: { select: { name: true } } },
            take: 5,
            orderBy: { name: "asc" },
          })
        : Promise.resolve([]),
      canCollection
        ? prisma.collection.findMany({
            where: {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { slug: { contains: query, mode: "insensitive" } },
              ],
            },
            take: 5,
            orderBy: { name: "asc" },
          })
        : Promise.resolve([]),
      canOrder
        ? prisma.whatsAppOrder.findMany({
            where: {
              OR: [
                { customerName: { contains: query, mode: "insensitive" } },
                { customerPhone: { contains: query, mode: "insensitive" } },
              ],
            },
            take: 5,
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
      canBlog
        ? prisma.blog.findMany({
            where: {
              OR: [
                { title: { contains: query, mode: "insensitive" } },
                { slug: { contains: query, mode: "insensitive" } },
                { excerpt: { contains: query, mode: "insensitive" } },
              ],
            },
            take: 5,
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
    ]);

  // NOTE: the original also searched prisma.brand, but schema.prisma has no
  // Brand model, so that call could never have worked. Brand results removed.
  return [
    ...products.map((p) => ({
      id: p.id,
      type: "product" as const,
      title: p.name,
      subtitle: p.slug,
      href: `/admin/products/${p.id}/edit`,
    })),
    ...categories.map((c) => ({
      id: c.id,
      type: "category" as const,
      title: c.name,
      subtitle: c.parent ? `Subcategory of ${c.parent.name}` : "Top-level",
      href: "/admin/categories",
    })),
    ...collections.map((col) => ({
      id: col.id,
      type: "collection" as const,
      title: col.name,
      subtitle: `/${col.slug}`,
      href: "/admin/collections",
    })),
    ...whatsAppOrders.map((o) => ({
      id: o.id,
      type: "whatsapp-order" as const,
      title: o.customerName || "Unnamed lead",
      subtitle: o.customerPhone ?? o.status,
      href: "/admin/whatsapp-orders",
    })),
    ...blogs.map((b) => ({
      id: b.id,
      type: "blog" as const,
      title: b.title,
      subtitle: b.excerpt,
      href: `/admin/blogs/${b.slug}`,
    })),
  ];
}
