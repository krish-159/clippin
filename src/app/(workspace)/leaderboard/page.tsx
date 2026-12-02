"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Zap } from "lucide-react";
import { CREATOR_LEVELS, formatINRFromPaise, formatViews, getCreatorLevel } from "@/lib/format";
import { WorkspaceShell } from "@/components/workspace-shell";

interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  stateName: string | null;
  approvedViewsTotal: number;
  lifetimeEarnedPaise: number;
  metricValue: number;
}

export default function LeaderboardPage() {
  const [tab, setTab] = useState<"views_weekly" | "earnings_all">("views_weekly");

  const { data, isLoading } = useQuery<{ resetIn: string; entries: LeaderboardEntry[] }>({
    queryKey: ["leaderboard-full", tab],
    queryFn: async () => {
      const res = await fetch(`/api/leaderboard?tab=${tab}&limit=25`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const entries = data?.entries ?? [];

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
                Creator Leaderboard
              </h1>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Weekly views reset every Monday 00:00 IST ({data?.resetIn ?? "calculating..."}).
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Leaderboard view"
            className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-1 text-xs font-bold"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "views_weekly"}
              onClick={() => setTab("views_weekly")}
              className={`rounded-full px-4 py-2 transition ${
                tab === "views_weekly" ? "bg-[#0A0A0A] text-white" : "text-[#475569]"
              }`}
            >
              Weekly Views
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "earnings_all"}
              onClick={() => setTab("earnings_all")}
              className={`rounded-full px-4 py-2 transition ${
                tab === "earnings_all" ? "bg-[#0A0A0A] text-white" : "text-[#475569]"
              }`}
            >
              Top Earners (₹)
            </button>
          </div>
        </header>

        {/* Ranked Table */}
        <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Creator rankings</caption>
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th scope="col" className="px-5 py-3.5">Rank</th>
                  <th scope="col" className="px-5 py-3.5">Creator</th>
                  <th scope="col" className="px-5 py-3.5">Tier</th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    {tab === "views_weekly" ? "Weekly Views" : "Lifetime Earned"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading && (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-xs text-[#475569]">
                      Loading rankings...
                    </td>
                  </tr>
                )}
                {entries.map((row) => {
                  const lvl = getCreatorLevel(row.approvedViewsTotal);
                  return (
                    <tr key={row.userId} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <span
                          className={`font-mono-num inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${
                            row.rank === 1
                              ? "bg-[#10B981] text-white"
                              : row.rank === 2
                                ? "bg-[#0A0A0A] text-white"
                                : row.rank === 3
                                  ? "bg-amber-400 text-slate-950"
                                  : "bg-slate-100 text-[#475569]"
                          }`}
                        >
                          #{row.rank}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0F172A]">{row.name}</p>
                        <p className="text-xs text-[#475569]">{row.stateName || "India"}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                          style={{ backgroundColor: lvl.badgeColor }}
                        >
                          {lvl.name}
                        </span>
                      </td>
                      <td className="font-mono-num px-5 py-3.5 text-right font-extrabold text-[#059669]">
                        {tab === "views_weekly"
                          ? `${formatViews(row.metricValue)} views`
                          : formatINRFromPaise(row.metricValue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 6-Tier Creator Levels Reference */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
              6-Tier Creator Levels &amp; Unlocks
            </h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CREATOR_LEVELS.map((lvl) => (
              <div
                key={lvl.tier}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: lvl.badgeColor }}
                  >
                    Tier {lvl.tier}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[#059669]">
                    {lvl.minViews === 0 ? "0+" : formatViews(lvl.minViews, true)} views
                  </span>
                </div>
                <h3 className="font-heading mt-2 text-sm font-extrabold text-[#0F172A]">
                  {lvl.name}
                </h3>
                <p className="mt-1 text-xs text-[#475569]">{lvl.perks}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
