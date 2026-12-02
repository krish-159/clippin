"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Trophy } from "lucide-react";
import { formatINRFromPaise, formatViews } from "@/lib/format";

interface LeaderboardRow {
  rank: number;
  userId: string;
  name: string;
  stateName: string | null;
  approvedViewsTotal: number;
  lifetimeEarnedPaise: number;
  metricValue: number;
}

export function TopRankingsWidget() {
  const [tab, setTab] = useState<"views_weekly" | "earnings_all">("views_weekly");

  const { data } = useQuery<{ resetIn: string; entries: LeaderboardRow[] }>({
    queryKey: ["leaderboard-compact", tab],
    queryFn: async () => {
      const res = await fetch(`/api/leaderboard?tab=${tab}&limit=3`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const entries = data?.entries ?? [];

  return (
    <section
      aria-label="Top rankings"
      className="rounded-2xl border border-[#E2E8F0] bg-white p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
            TOP RANKINGS
          </h2>
        </div>
        {data?.resetIn && (
          <span className="font-mono-num text-[10px] font-semibold text-[#475569]">
            Reset {data.resetIn}
          </span>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Ranking metric"
        className="mt-3 grid grid-cols-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[11px] font-bold"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "views_weekly"}
          onClick={() => setTab("views_weekly")}
          className={`rounded-full py-1.5 transition ${
            tab === "views_weekly" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#475569]"
          }`}
        >
          Top Views · Week
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "earnings_all"}
          onClick={() => setTab("earnings_all")}
          className={`rounded-full py-1.5 transition ${
            tab === "earnings_all" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#475569]"
          }`}
        >
          Top Earners · ₹
        </button>
      </div>

      <ol className="mt-3 space-y-2.5">
        {entries.slice(0, 3).map((row) => (
          <li
            key={row.userId}
            className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F8FAFC] px-3 py-2"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                  row.rank === 1
                    ? "bg-[#10B981] text-white"
                    : row.rank === 2
                      ? "bg-slate-900 text-white"
                      : "bg-slate-200 text-[#0F172A]"
                }`}
              >
                #{row.rank}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#0F172A]">{row.name}</p>
                <p className="truncate text-[10px] text-[#475569]">{row.stateName || "India"}</p>
              </div>
            </div>
            <span className="font-mono-num shrink-0 text-xs font-bold text-[#059669]">
              {tab === "views_weekly"
                ? `${formatViews(row.metricValue)} views`
                : formatINRFromPaise(row.metricValue)}
            </span>
          </li>
        ))}
      </ol>

      <Link
        href="/leaderboard"
        className="mt-3 flex items-center justify-center gap-1 rounded-full border border-[#E2E8F0] py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50"
      >
        See full leaderboard
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </section>
  );
}
