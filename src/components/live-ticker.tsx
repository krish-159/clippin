"use client";

import React, { useEffect, useState } from "react";
import { Radio } from "lucide-react";
import { formatRelativeTime } from "@/lib/format";

export interface TickerItem {
  id: string;
  eventType: string;
  publicLabel: string;
  stateName: string | null;
  amountPaise: number | null;
  campaignId: string | null;
  createdAt: string;
}

export function LiveTicker({ initialEvents = [] }: { initialEvents?: TickerItem[] }) {
  const [events, setEvents] = useState<TickerItem[]>(initialEvents);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const es = new EventSource("/api/stream/ticker");
    es.addEventListener("open", () => setConnected(true));
    es.addEventListener("init", (e) => {
      try {
        const list = JSON.parse((e as MessageEvent).data) as TickerItem[];
        setEvents(list);
        setConnected(true);
      } catch {
        // ignore parse errors
      }
    });
    es.addEventListener("activity", (e) => {
      try {
        const item = JSON.parse((e as MessageEvent).data) as TickerItem;
        setEvents((prev) => [item, ...prev.filter((p) => p.id !== item.id)].slice(0, 15));
      } catch {
        // ignore parse errors
      }
    });
    es.addEventListener("error", () => setConnected(false));

    return () => es.close();
  }, []);

  return (
    <section
      aria-label="Live platform activity"
      className="rounded-2xl border border-[#E2E8F0] bg-white p-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#10B981]" />
          </span>
          <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
            HAPPENING NOW
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#059669]">
          <Radio className="h-3 w-3" aria-hidden="true" />
          {connected ? "SSE LIVE" : "LIVE"}
        </span>
      </div>

      <ul className="mt-3 max-h-[270px] space-y-2.5 overflow-y-auto pr-1 [overscroll-behavior:contain]">
        {events.slice(0, 8).map((ev) => (
          <li
            key={ev.id}
            className="animate-ticker-in flex items-start justify-between gap-2 border-b border-slate-100 pb-2 text-xs last:border-b-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="font-medium leading-snug text-[#0F172A]">{ev.publicLabel}</p>
              <p className="mt-0.5 text-[11px] text-[#475569]">
                {ev.stateName ? `${ev.stateName} · ` : ""}
                {formatRelativeTime(ev.createdAt)}
              </p>
            </div>
            <span
              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                ev.eventType === "UPI_WITHDRAWAL"
                  ? "bg-emerald-500"
                  : ev.eventType === "CAMPAIGN_LAUNCHED"
                    ? "bg-blue-600"
                    : "bg-amber-500"
              }`}
            />
          </li>
        ))}
        {events.length === 0 && (
          <li className="py-4 text-center text-xs text-[#475569]">
            Waiting for live marketplace activity...
          </li>
        )}
      </ul>
    </section>
  );
}
