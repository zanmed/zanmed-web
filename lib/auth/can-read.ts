import { admin, staff, writer } from "@/lib/auth/permissions";

const ROLES = { admin, staff, writer } as const;

type Statements = Record<string, readonly string[] | undefined>;

export function canRead(
  role: string | null | undefined,
  resource: string,
): boolean {
  if (!role || !Object.prototype.hasOwnProperty.call(ROLES, role)) return false;
  const statements = ROLES[role as keyof typeof ROLES].statements as Statements;
  return statements[resource]?.includes("read") ?? false;
}
