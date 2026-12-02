import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRedisClient } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const checks = { db: false, redis: false };
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.db = true;
  } catch {
    checks.db = false;
  }

  const redis = getRedisClient();
  if (redis) {
    try {
      const pong = await redis.ping();
      checks.redis = pong === "PONG";
    } catch {
      checks.redis = false;
    }
  }

  const status = checks.db ? 200 : 503;
  return NextResponse.json(
    {
      ok: checks.db,
      checks,
      paymentMode: process.env.PAYMENT_MODE === "live" ? "live" : "mock",
      socialApiMode: process.env.SOCIAL_API_MODE === "live" ? "live" : "mock",
      timestamp: new Date().toISOString(),
    },
    { status }
  );
}
