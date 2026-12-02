import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createRedisSubscriber,
  PublicTickerEvent,
  subscribeLocalTicker,
  TICKER_CHANNEL,
} from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closed = true;
        }
      };

      // 1. Send last 15 ActivityEvents immediately on connect
      try {
        const recent = await prisma.activityEvent.findMany({
          orderBy: { createdAt: "desc" },
          take: 15,
        });
        const formatted: PublicTickerEvent[] = recent.map((r) => ({
          id: r.id,
          eventType: r.eventType,
          publicLabel: r.publicLabel,
          stateName: r.stateName,
          amountPaise: r.amountPaise !== null ? Number(r.amountPaise) : null,
          campaignId: r.campaignId,
          createdAt: r.createdAt.toISOString(),
        }));
        send("init", formatted);
      } catch {
        send("init", []);
      }

      // 2. Subscribe to local EventEmitter (always works even if Redis is offline)
      const seenIds = new Set<string>();
      const pushUnique = (ev: PublicTickerEvent) => {
        if (seenIds.has(ev.id)) return;
        seenIds.add(ev.id);
        send("activity", ev);
      };

      const unsubLocal = subscribeLocalTicker(pushUnique);

      // 3. Also subscribe to Redis Pub/Sub if available
      const redisSub = createRedisSubscriber();
      if (redisSub) {
        try {
          await redisSub.subscribe(TICKER_CHANNEL);
          redisSub.on("message", (_chan, msg) => {
            try {
              const ev = JSON.parse(msg) as PublicTickerEvent;
              pushUnique(ev);
            } catch {
              // ignore malformed
            }
          });
        } catch {
          // ignore if Redis unavailable
        }
      }

      const heartbeat = setInterval(() => {
        if (!closed) {
          try {
            controller.enqueue(encoder.encode(": keepalive\n\n"));
          } catch {
            closed = true;
          }
        }
      }, 20000);

      req.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(heartbeat);
        unsubLocal();
        if (redisSub) {
          redisSub.quit().catch(() => {});
        }
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
