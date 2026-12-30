import { Redis } from "@upstash/redis";

export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  cache: "no-store",
});

export const rateLimitRedis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? redis
    : undefined;

if (!rateLimitRedis && process.env.NODE_ENV === "production") {
  console.warn(
    "[redis] UPSTASH_REDIS_REST_URL/TOKEN not set: rate limiting is per-instance and in-memory only.",
  );
}
