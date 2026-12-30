// Pure, client-safe helpers for the dashboard search. Keep this file free of server-only
// imports: the search box (a client component) imports it.

export type SearchResultType =
  | "product"
  | "category"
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

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 100;
export const PER_TYPE_LIMIT = 5;

/** Collapse whitespace, trim and cap the length. Non-strings become "". */
export function normalizeQuery(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
}

/** Where each result type lives in the dashboard (must match the app/admin routes). */
export const searchHref = {
  // app/admin/products/[slug]/edit
  product: (slug: string) => `/admin/products/${encodeURIComponent(slug)}/edit`,
  // app/admin/blogs/[id]/edit
  blog: (id: string) => `/admin/blogs/${encodeURIComponent(id)}/edit`,
  category: () => "/admin/categories",
  collection: () => "/admin/collections",
  whatsappOrder: () => "/admin/whatsapp-orders",
} as const;

export function truncate(text: string | null | undefined, max: number): string {
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
