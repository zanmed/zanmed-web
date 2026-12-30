"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requirePermission } from "@/lib/auth/require-permission";
import { createDashboardUserSchema } from "@/lib/validations/user";

export type ActionState = { status: "idle" | "error"; message?: string };
const idle: ActionState = { status: "idle" };

export type DashboardRole = "admin" | "staff" | "writer";

// TypeScript types vanish at runtime and server actions are public endpoints,
// so the role and user id are validated again here.
const roleSchema = z.enum(["admin", "staff", "writer"]);
const userIdSchema = z.string().min(1).max(100);

export async function createDashboardUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let session;
  try {
    session = await requirePermission({ user: ["create"] });
  } catch {
    return {
      status: "error",
      message: "You don't have permission to do this.",
    };
  }

  const parsed = createDashboardUserSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Invalid input",
    };
  }

  try {
    await auth.api.createUser({ body: parsed.data, headers: await headers() });
  } catch {
    return {
      status: "error",
      message: "Could not create user — that email may already be in use.",
    };
  }

  void session;
  revalidatePath("/admin/users");
  return idle;
}

export async function setDashboardUserRole(
  userId: string,
  role: DashboardRole,
) {
  let session;
  try {
    session = await requirePermission({ user: ["set-role"] });
  } catch {
    return {
      status: "error",
      message: "You don't have permission to do this.",
    };
  }

  const parsedRole = roleSchema.safeParse(role);
  const parsedId = userIdSchema.safeParse(userId);
  if (!parsedRole.success || !parsedId.success) {
    return { status: "error", message: "Invalid role or user." };
  }

  if (session.user.id === userId) {
    throw new Error("You can't change your own role.");
  }

  await auth.api.setRole({
    body: { userId: parsedId.data, role: parsedRole.data },
    headers: await headers(),
  });
  revalidatePath("/admin/users");
}

export async function banDashboardUser(userId: string, reason: string) {
  let session;
  try {
    session = await requirePermission({ user: ["ban"] });
  } catch {
    return {
      status: "error",
      message: "You don't have permission to do this.",
    };
  }

  const parsedId = userIdSchema.safeParse(userId);
  if (!parsedId.success) {
    return { status: "error", message: "Invalid user." };
  }

  if (session.user.id === userId) {
    throw new Error("You can't ban your own account.");
  }

  await auth.api.banUser({
    body: {
      userId: parsedId.data,
      banReason: typeof reason === "string" ? reason.slice(0, 500) : undefined,
    },
    headers: await headers(),
  });
  revalidatePath("/admin/users");
}

export async function unbanDashboardUser(userId: string) {
  try {
    await requirePermission({ user: ["ban"] });
  } catch {
    return {
      status: "error",
      message: "You don't have permission to do this.",
    };
  }

  const parsedId = userIdSchema.safeParse(userId);
  if (!parsedId.success) {
    return { status: "error", message: "Invalid user." };
  }

  await auth.api.unbanUser({
    body: { userId: parsedId.data },
    headers: await headers(),
  });
  revalidatePath("/admin/users");
}
