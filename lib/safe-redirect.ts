export function safeInternalPath(
  raw: string | null | undefined,
  fallback = "/admin",
  prefix = "/admin",
): string {
  if (!raw || typeof raw !== "string") return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;

  try {
    const base = "https://redirect-check.invalid";
    const url = new URL(raw, base);
    if (url.origin !== base) return fallback;
    const underPrefix =
      url.pathname === prefix || url.pathname.startsWith(`${prefix}/`);
    if (!underPrefix) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
