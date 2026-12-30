"use server";

import { prisma } from "@/lib/prisma";
import { requireDashboardSession } from "@/lib/auth/require-dashboard-user";
import { canRead } from "@/lib/auth/can-read";
import {
  MIN_QUERY_LENGTH,
  PER_TYPE_LIMIT,
  normalizeQuery,
  searchHref,
  truncate,
  type SearchResult,
} from "@/lib/admin-search";

function when<T>(allowed: boolean, query: () => Promise<T[]>): Promise<T[]> {
  return allowed ? query() : Promise.resolve([]);
}

export async function globalSearch(rawQuery: string): Promise<SearchResult[]> {
  const query = normalizeQuery(rawQuery);
  if (query.length < MIN_QUERY_LENGTH) return [];

  let role: string;
  try {
    ({ role } = await requireDashboardSession());
  } catch {
    return [];
  }

  const text = { contains: query, mode: "insensitive" as const };
  const phoneQuery = query.replace(/[\s().-]/g, "");
  const phoneTerms = [
    text,
    ...(phoneQuery && phoneQuery !== query ? [{ contains: phoneQuery }] : []),
  ];

  const [products, categories, collections, orders, blogs] = await Promise.all([
    when(canRead(role, "product"), () =>
      prisma.product.findMany({
        where: { OR: [{ name: text }, { slug: text }] },
        select: { id: true, name: true, slug: true },
        orderBy: { updatedAt: "desc" },
        take: PER_TYPE_LIMIT,
      }),
    ),
    when(canRead(role, "category"), () =>
      prisma.category.findMany({
        where: { OR: [{ name: text }, { slug: text }] },
        select: { id: true, name: true, parent: { select: { name: true } } },
        orderBy: { name: "asc" },
        take: PER_TYPE_LIMIT,
      }),
    ),
    when(canRead(role, "collection"), () =>
      prisma.collection.findMany({
        where: { OR: [{ name: text }, { slug: text }] },
        select: { id: true, name: true, slug: true },
        orderBy: { name: "asc" },
        take: PER_TYPE_LIMIT,
      }),
    ),
    when(canRead(role, "whatsAppOrder"), () =>
      prisma.whatsAppOrder.findMany({
        where: {
          OR: [
            { customerName: text },
            ...phoneTerms.map((t) => ({ customerPhone: t })),
          ],
        },
        select: {
          id: true,
          customerName: true,
          customerPhone: true,
          status: true,
        },
        orderBy: { createdAt: "desc" },
        take: PER_TYPE_LIMIT,
      }),
    ),
    when(canRead(role, "blog"), () =>
      prisma.blog.findMany({
        where: { OR: [{ title: text }, { slug: text }, { excerpt: text }] },
        select: { id: true, title: true, excerpt: true },
        orderBy: { createdAt: "desc" },
        take: PER_TYPE_LIMIT,
      }),
    ),
  ]);

  return [
    ...products.map((p) => ({
      id: p.id,
      type: "product" as const,
      title: p.name,
      subtitle: p.slug,
      href: searchHref.product(p.slug),
    })),
    ...categories.map((c) => ({
      id: c.id,
      type: "category" as const,
      title: c.name,
      subtitle: c.parent ? `Subcategory of ${c.parent.name}` : "Top-level",
      href: searchHref.category(),
    })),
    ...collections.map((col) => ({
      id: col.id,
      type: "collection" as const,
      title: col.name,
      subtitle: `/${col.slug}`,
      href: searchHref.collection(),
    })),
    ...orders.map((o) => ({
      id: o.id,
      type: "whatsapp-order" as const,
      title: o.customerName || "Unnamed lead",
      subtitle: o.customerPhone ?? String(o.status),
      href: searchHref.whatsappOrder(),
    })),
    ...blogs.map((b) => ({
      id: b.id,
      type: "blog" as const,
      title: b.title,
      subtitle: truncate(b.excerpt, 80),
      href: searchHref.blog(b.id),
    })),
  ];
}
