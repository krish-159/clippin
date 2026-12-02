import { NextRequest } from "next/server";
import { getRedisClient } from "./redis";

const globalForRateLimit = globalThis as unknown as {
  memLimits?: Map<string, { count: number; resetAt: number }>;
};

function getMemLimits() {
  if (!globalForRateLimit.memLimits) {
    globalForRateLimit.memLimits = new Map();
  }
  return globalForRateLimit.memLimits;
}

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "127.0.0.1";
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

/**
 * Fixed-window rate limiter backed by Redis with safe in-memory fallback.
 */
export async function checkRateLimit(params: {
  key: string;
  limit: number;
  windowSec: number;
}): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  const redis = getRedisClient();
  const fullKey = `rl:${params.key}`;

  if (redis) {
    try {
      const count = await redis.incr(fullKey);
      if (count === 1) {
        await redis.expire(fullKey, params.windowSec);
      }
      const ttl = await redis.ttl(fullKey);
      const retryAfterSec = ttl > 0 ? ttl : params.windowSec;
      return {
        allowed: count <= params.limit,
        remaining: Math.max(0, params.limit - count),
        retryAfterSec,
      };
    } catch {
      // Fall back to in-memory limiter
    }
  }

  const map = getMemLimits();
  const now = Date.now();
  const existing = map.get(fullKey);
  if (!existing || now >= existing.resetAt) {
    map.set(fullKey, { count: 1, resetAt: now + params.windowSec * 1000 });
    return { allowed: true, remaining: params.limit - 1, retryAfterSec: params.windowSec };
  }

  existing.count += 1;
  const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return {
    allowed: existing.count <= params.limit,
    remaining: Math.max(0, params.limit - existing.count),
    retryAfterSec,
  };
}
