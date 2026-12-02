import { EventEmitter } from "events";
import Redis from "ioredis";
import { getCurrentIsoWeekKey } from "./format";
import { prisma } from "./prisma";

export const TICKER_CHANNEL = "clippin:ticker";

export interface PublicTickerEvent {
  id: string;
  eventType: string;
  publicLabel: string;
  stateName: string | null;
  amountPaise: number | null;
  campaignId: string | null;
  createdAt: string;
}

const globalForRealtime = globalThis as unknown as {
  tickerEmitter?: EventEmitter;
  redisPub?: Redis | null;
  redisSub?: Redis | null;
  redisInitTried?: boolean;
};

function getEmitter(): EventEmitter {
  if (!globalForRealtime.tickerEmitter) {
    globalForRealtime.tickerEmitter = new EventEmitter();
    globalForRealtime.tickerEmitter.setMaxListeners(200);
  }
  return globalForRealtime.tickerEmitter;
}

export function getRedisClient(): Redis | null {
  if (globalForRealtime.redisPub !== undefined) {
    return globalForRealtime.redisPub;
  }
  const url = process.env.REDIS_URL;
  if (!url) {
    globalForRealtime.redisPub = null;
    return null;
  }
  try {
    const client = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 2) return null;
        return 300;
      },
    });
    client.on("error", () => {
      // Fall back gracefully to in-memory emitter when Redis is offline
    });
    globalForRealtime.redisPub = client;
    return client;
  } catch {
    globalForRealtime.redisPub = null;
    return null;
  }
}

export function createRedisSubscriber(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  try {
    const sub = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 2) return null;
        return 300;
      },
    });
    sub.on("error", () => {
      // Ignore connection errors; SSE will still get in-memory broadcasts
    });
    return sub;
  } catch {
    return null;
  }
}

/**
 * Strips any accidental PII (phones, emails, UPI IDs) and publishes a public ticker event
 * to PostgreSQL ActivityEvent, Redis Pub/Sub (if available), and local EventEmitter.
 */
export async function emitTickerEvent(input: {
  eventType: "UPI_WITHDRAWAL" | "CAMPAIGN_LAUNCHED" | "CLIP_APPROVED";
  firstNameOrHandle: string;
  actionSummary: string;
  stateName?: string | null;
  amountPaise?: number | bigint | null;
  campaignId?: string | null;
}): Promise<PublicTickerEvent> {
  const safeActor = input.firstNameOrHandle
    .replace(/\+?\d{7,}/g, "")
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+/g, "")
    .trim()
    .split(/\s+/)[0] || "Creator";

  const cleanLabel = `${safeActor} ${input.actionSummary}`
    .replace(/\+?\d{7,}/g, "")
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+/g, "")
    .trim();

  const amountNum =
    input.amountPaise !== undefined && input.amountPaise !== null
      ? Number(input.amountPaise)
      : null;

  const row = await prisma.activityEvent.create({
    data: {
      eventType: input.eventType,
      publicLabel: cleanLabel,
      stateName: input.stateName ?? null,
      amountPaise: amountNum !== null ? BigInt(amountNum) : null,
      campaignId: input.campaignId ?? null,
    },
  });

  const payload: PublicTickerEvent = {
    id: row.id,
    eventType: row.eventType,
    publicLabel: row.publicLabel,
    stateName: row.stateName,
    amountPaise: row.amountPaise !== null ? Number(row.amountPaise) : null,
    campaignId: row.campaignId,
    createdAt: row.createdAt.toISOString(),
  };

  getEmitter().emit("ticker", payload);

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.publish(TICKER_CHANNEL, JSON.stringify(payload));
    } catch {
      // Local emitter already notified
    }
  }

  return payload;
}

export function subscribeLocalTicker(cb: (ev: PublicTickerEvent) => void): () => void {
  const emitter = getEmitter();
  emitter.on("ticker", cb);
  return () => emitter.off("ticker", cb);
}

export async function incrLeaderboardViews(userId: string, deltaViews: number) {
  if (deltaViews <= 0) return;
  const redis = getRedisClient();
  if (!redis) return;
  try {
    const weekKey = `lb:views:${getCurrentIsoWeekKey()}`;
    await redis.zincrby(weekKey, deltaViews, userId);
  } catch {
    // DB fallback handles cold/offline Redis
  }
}

export async function incrLeaderboardRupees(userId: string, deltaPaise: number) {
  if (deltaPaise <= 0) return;
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.zincrby("lb:rupees:all", Math.round(deltaPaise / 100), userId);
  } catch {
    // DB fallback handles cold/offline Redis
  }
}

export async function getLeaderboard(tab: "views_weekly" | "earnings_all", limit = 10) {
  const redis = getRedisClient();
  const key = tab === "views_weekly" ? `lb:views:${getCurrentIsoWeekKey()}` : "lb:rupees:all";

  if (redis) {
    try {
      const raw = await redis.zrevrange(key, 0, limit - 1, "WITHSCORES");
      if (raw.length >= 2) {
        const ids: string[] = [];
        const scoreMap = new Map<string, number>();
        for (let i = 0; i < raw.length; i += 2) {
          ids.push(raw[i]);
          scoreMap.set(raw[i], Number(raw[i + 1]));
        }
        const users = await prisma.user.findMany({
          where: { id: { in: ids }, isBanned: false },
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            stateName: true,
            approvedViewsTotal: true,
            lifetimeEarnedPaise: true,
          },
        });
        const userMap = new Map(users.map((u) => [u.id, u]));
        return ids
          .map((id, idx) => {
            const u = userMap.get(id);
            if (!u) return null;
            const score = scoreMap.get(id) ?? 0;
            return {
              rank: idx + 1,
              userId: u.id,
              name: u.name,
              avatarUrl: u.avatarUrl,
              stateName: u.stateName,
              approvedViewsTotal: Number(u.approvedViewsTotal),
              lifetimeEarnedPaise: Number(u.lifetimeEarnedPaise),
              metricValue: tab === "views_weekly" ? score : Number(u.lifetimeEarnedPaise),
            };
          })
          .filter(Boolean);
      }
    } catch {
      // Fallback to PostgreSQL below
    }
  }

  // PostgreSQL fallback
  const users = await prisma.user.findMany({
    where: { isBanned: false },
    orderBy:
      tab === "views_weekly"
        ? { approvedViewsTotal: "desc" }
        : { lifetimeEarnedPaise: "desc" },
    take: limit,
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      stateName: true,
      approvedViewsTotal: true,
      lifetimeEarnedPaise: true,
    },
  });

  return users.map((u, idx) => ({
    rank: idx + 1,
    userId: u.id,
    name: u.name,
    avatarUrl: u.avatarUrl,
    stateName: u.stateName,
    approvedViewsTotal: Number(u.approvedViewsTotal),
    lifetimeEarnedPaise: Number(u.lifetimeEarnedPaise),
    metricValue:
      tab === "views_weekly"
        ? Number(u.approvedViewsTotal)
        : Number(u.lifetimeEarnedPaise),
  }));
}
