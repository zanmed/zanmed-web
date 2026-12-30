import "server-only";
import { headers } from "next/headers";
import {
  whatsappLogRateLimiter,
  fallbackWhatsappLogRateLimiter,
} from "@/lib/rate-limit";

/**
 * Rate limit for public server actions that write to the database.
 * Fails OPEN on limiter errors: these actions only log a lead, and the
 * customer must still reach WhatsApp even if Redis is down.
 */
export async function allowPublicWrite(bucket: string): Promise<boolean> {
  try {
    const h = await headers();
    const ip =
      h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      h.get("x-real-ip")?.trim() ||
      "unknown";
    const limiter = whatsappLogRateLimiter ?? fallbackWhatsappLogRateLimiter;
    const { success } = await limiter.limit(`${bucket}:${ip}`);
    return success;
  } catch (err) {
    console.error("[rate-limit-action] limiter failed, allowing request", err);
    return true;
  }
}
