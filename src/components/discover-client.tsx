"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, Flame, Play, Sparkles, TrendingUp, X } from "lucide-react";
import { formatINRFromPaise, formatViews } from "@/lib/format";
import { VerifiedBadge } from "./brand-mark";
import { CampaignCard, CampaignCardData } from "./campaign-card";
import { DEFAULT_FILTERS, DiscoverFilters, FloatingSearchBar } from "./floating-search-bar";
import { TickerItem } from "./live-ticker";
import { WorkspaceShell } from "./workspace-shell";

interface DiscoverTopClip {
  id: string;
  title: string;
  creatorName: string;
  handle: string;
  views: number;
  earnedPaise: number;
  platform: string;
  campaignId: string;
}

export interface DiscoverCampaignExt extends CampaignCardData {
  goal: string;
  language: string;
  category: string;
  searchCount24h: number;
  searchCount7d: number;
  searchCount30d: number;
}

export function DiscoverClient({
  initialCampaigns,
  topClips,
  initialTicker,
}: {
  initialCampaigns: DiscoverCampaignExt[];
  topClips: DiscoverTopClip[];
  initialTicker: TickerItem[];
}) {
  const [filters, setFilters] = useState<DiscoverFilters>(DEFAULT_FILTERS);
  const [heroIdx, setHeroIdx] = useState(0);
  const [searchWindow, setSearchWindow] = useState<"24h" | "7d" | "30d">("24h");
  const [activeClip, setActiveClip] = useState<DiscoverTopClip | null>(null);
  const [extraCampaigns, setExtraCampaigns] = useState<DiscoverCampaignExt[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const clipDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = clipDialogRef.current;
    if (!dlg) return;
    if (activeClip && !dlg.open) dlg.showModal();
    else if (!activeClip && dlg.open) dlg.close();
  }, [activeClip]);

  const featuredList = initialCampaigns.filter((c) => c.isFeatured);
  const heroSlides = featuredList.length > 0 ? featuredList : initialCampaigns.slice(0, 3);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const t = setInterval(() => setHeroIdx((i) => (i + 1) % heroSlides.length), 5500);
    return () => clearInterval(t);
  }, [heroSlides.length]);

  const activeHero = heroSlides[heroIdx % Math.max(1, heroSlides.length)];

  const hasActiveFilter =
    filters.q.trim() !== "" ||
    filters.type !== "ALL" ||
    filters.sort !== "newest" ||
    filters.model !== "ALL" ||
    filters.category !== "ALL" ||
    filters.budgetBand !== "ANY" ||
    filters.platform !== "ALL";

  const { data: filteredData, isLoading } = useQuery<{
    campaigns: DiscoverCampaignExt[];
    nextCursor?: string | null;
  }>({
    queryKey: ["discover-campaigns", filters],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (filters.q) qs.set("q", filters.q);
      if (filters.type !== "ALL") qs.set("type", filters.type);
      if (filters.sort !== "newest") qs.set("sort", filters.sort);
      if (filters.model !== "ALL") qs.set("model", filters.model);
      if (filters.category !== "ALL") qs.set("category", filters.category);
      if (filters.budgetBand !== "ANY") qs.set("budgetBand", filters.budgetBand);
      if (filters.platform !== "ALL") qs.set("platform", filters.platform);
      const res = await fetch(`/api/campaigns?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    initialData: hasActiveFilter ? undefined : { campaigns: initialCampaigns, nextCursor: null },
  });

  useEffect(() => {
    setExtraCampaigns([]);
    setNextCursor(filteredData?.nextCursor ?? null);
  }, [filteredData]);

  const campaigns = [...(filteredData?.campaigns ?? initialCampaigns), ...extraCampaigns];

  async function handleLoadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const qs = new URLSearchParams({ cursor: nextCursor });
      if (filters.q) qs.set("q", filters.q);
      if (filters.type !== "ALL") qs.set("type", filters.type);
      if (filters.sort !== "newest") qs.set("sort", filters.sort);
      if (filters.model !== "ALL") qs.set("model", filters.model);
      if (filters.category !== "ALL") qs.set("category", filters.category);
      if (filters.budgetBand !== "ANY") qs.set("budgetBand", filters.budgetBand);
      if (filters.platform !== "ALL") qs.set("platform", filters.platform);
      const res = await fetch(`/api/campaigns?${qs.toString()}`);
      if (res.ok) {
        const more = (await res.json()) as {
          campaigns: DiscoverCampaignExt[];
          nextCursor: string | null;
        };
        setExtraCampaigns((prev) => [...prev, ...more.campaigns]);
        setNextCursor(more.nextCursor);
      }
    } finally {
      setLoadingMore(false);
    }
  }

  const mostSearched = [...initialCampaigns].sort((a, b) => {
    if (searchWindow === "24h") return b.searchCount24h - a.searchCount24h;
    if (searchWindow === "7d") return b.searchCount7d - a.searchCount7d;
    return b.searchCount30d - a.searchCount30d;
  });

  return (
    <WorkspaceShell initialTicker={initialTicker}>
      <div className="space-y-8 pb-20">
        {/* Hero Featured Carousel */}
        {activeHero && (
          <section
            aria-label="Featured campaigns"
            className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#064E3B] p-6 text-white shadow-lg sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#0F172A]">
                  {activeHero.org.name.charAt(0)}
                </span>
                <span className="text-sm font-bold">{activeHero.org.name}</span>
                {activeHero.org.isVerified && <VerifiedBadge />}
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                  {activeHero.language} · {activeHero.category}
                </span>
              </div>
              <span className="font-mono-num rounded-full bg-[#ECFDF5] px-3.5 py-1 text-xs font-extrabold text-[#059669]">
                {formatINRFromPaise(activeHero.cpmPaise)}/1K views
              </span>
            </div>

            <h1 className="font-heading mt-4 max-w-2xl text-2xl font-extrabold leading-tight sm:text-3xl">
              {activeHero.title}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-slate-300">{activeHero.goal}</p>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Link
                  href={`/campaigns/${activeHero.id}`}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-[#0F172A] transition hover:bg-slate-100 sm:text-sm"
                >
                  View Campaign
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <div className="font-mono-num text-xs text-slate-300">
                  Budget{" "}
                  <span className="font-bold text-white">
                    {formatINRFromPaise(activeHero.budgetPaise, { compact: true })}
                  </span>{" "}
                  · Cap {formatINRFromPaise(activeHero.capPaise, { compact: true })}/clip
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {heroSlides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Show slide ${idx + 1}`}
                    onClick={() => setHeroIdx(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === heroIdx % heroSlides.length ? "w-6 bg-emerald-400" : "w-2 bg-white/30"
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Most Searched Band */}
        {!hasActiveFilter && (
          <section aria-label="Most searched campaigns">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                <h2 className="font-heading text-lg font-extrabold text-[#0F172A]">Most Searched</h2>
              </div>
              <div className="inline-flex rounded-full border border-[#E2E8F0] bg-white p-0.5 text-xs font-bold">
                {(["24h", "7d", "30d"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setSearchWindow(w)}
                    className={`rounded-full px-3 py-1 transition ${
                      searchWindow === w ? "bg-[#0A0A0A] text-white" : "text-[#475569]"
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
              {mostSearched.slice(0, 10).map((c, idx) => (
                <Link
                  key={c.id}
                  href={`/campaigns/${c.id}`}
                  className="flex w-[260px] shrink-0 items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3 transition hover:border-slate-300"
                >
                  <span className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-extrabold text-[#0F172A]">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#0F172A]">{c.org.name}</p>
                    <p className="truncate text-[11px] text-[#475569]">{c.title}</p>
                  </div>
                  <span className="font-mono-num shrink-0 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#059669]">
                    {formatINRFromPaise(c.cpmPaise)}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Top Clips 9:16 Showcase */}
        {!hasActiveFilter && topClips.length > 0 && (
          <section aria-label="Top performing clips">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
              <h2 className="font-heading text-lg font-extrabold text-[#0F172A]">Top Clips</h2>
            </div>
            <div className="mt-3 grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
              <div className="flex flex-col justify-between rounded-2xl bg-[#0F172A] p-5 text-white">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Verified Payouts
                  </span>
                  <h3 className="font-heading mt-3 text-lg font-extrabold">
                    What&apos;s paying out this week
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Real approved Reels &amp; Shorts sorted by verified Indian views and settled INR.
                  </p>
                </div>
                <Link
                  href="/leaderboard"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-emerald-400 hover:underline"
                >
                  See top creators →
                </Link>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-2">
                {topClips.map((clip, i) => {
                  const gradients = [
                    "from-slate-900 via-blue-900 to-emerald-800",
                    "from-zinc-900 via-red-900 to-orange-700",
                    "from-slate-950 via-sky-900 to-cyan-700",
                    "from-indigo-950 via-purple-900 to-pink-700",
                  ];
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => setActiveClip(clip)}
                      className={`relative aspect-[9/16] w-[170px] shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br text-left ${
                        gradients[i % gradients.length]
                      } p-3.5 text-white shadow-sm transition hover:-translate-y-0.5`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-bold backdrop-blur">
                          {formatViews(clip.views, true)} views
                        </span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20">
                          <Play className="h-3 w-3 fill-white" aria-hidden="true" />
                        </span>
                      </div>
                      <div className="absolute inset-x-3 bottom-3">
                        <span className="font-mono-num inline-block rounded-full bg-[#10B981] px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                          {formatINRFromPaise(clip.earnedPaise)}
                        </span>
                        <p className="mt-1.5 truncate text-xs font-bold">{clip.title}</p>
                        <p className="truncate text-[10px] text-slate-200">@{clip.handle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* New Campaigns Horizontal Carousel */}
        {!hasActiveFilter && (
          <section aria-label="New campaigns">
            <h2 className="font-heading text-lg font-extrabold text-[#0F172A]">New Campaigns</h2>
            <div className="mt-3 flex gap-4 overflow-x-auto pb-2">
              {initialCampaigns.slice(0, 4).map((c) => (
                <div key={c.id} className="w-[300px] shrink-0">
                  <CampaignCard campaign={c} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* All Campaigns 3-Column Grid */}
        <section aria-label="All campaigns">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-extrabold text-[#0F172A]">
              {hasActiveFilter ? `Matching Campaigns (${campaigns.length})` : "All Campaigns"}
            </h2>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="text-xs font-bold text-[#2563EB] hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-[300px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-white"
                />
              ))}
            </div>
          ) : campaigns.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center">
              <p className="font-heading text-base font-bold text-[#0F172A]">
                No campaigns match those filters
              </p>
              <p className="mt-1 text-sm text-[#475569]">
                Try clearing your category or budget filters to see all live INR campaigns.
              </p>
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="mt-4 rounded-full bg-[#0A0A0A] px-5 py-2 text-xs font-bold text-white"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <>
              <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {campaigns.map((c) => (
                  <CampaignCard key={c.id} campaign={c} />
                ))}
              </div>
              {nextCursor && (
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={handleLoadMore}
                    className="rounded-full border border-[#E2E8F0] bg-white px-6 py-2.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
                  >
                    {loadingMore ? "Loading..." : "Load More Campaigns"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* 9:16 Top Clip Preview Modal */}
      <dialog
        ref={clipDialogRef}
        closedby="any"
        aria-labelledby="top-clip-title"
        onClose={() => setActiveClip(null)}
        className="w-[min(92vw,360px)] rounded-3xl border border-slate-800 bg-slate-950 p-0 text-white shadow-2xl"
      >
        {activeClip && (
          <div className="p-5">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                {activeClip.platform} · @{activeClip.handle}
              </span>
              <button
                type="button"
                aria-label="Close clip preview"
                onClick={() => setActiveClip(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 flex aspect-[9/14] flex-col justify-between rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-emerald-900 p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono-num rounded-full bg-black/50 px-3 py-1 text-xs font-bold">
                  {formatViews(activeClip.views)} verified views
                </span>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
                  <Play className="h-5 w-5 fill-white" aria-hidden="true" />
                </span>
              </div>
              <div>
                <span className="font-mono-num inline-block rounded-full bg-[#10B981] px-3 py-1 text-xs font-extrabold text-slate-950">
                  {formatINRFromPaise(activeClip.earnedPaise)} Paid
                </span>
                <h2 id="top-clip-title" className="font-heading mt-2 text-lg font-extrabold">
                  {activeClip.title}
                </h2>
                <p className="text-xs text-slate-300">By {activeClip.creatorName}</p>
              </div>
            </div>
            <Link
              href={`/campaigns/${activeClip.campaignId}`}
              onClick={() => setActiveClip(null)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-xs font-extrabold text-[#0F172A] hover:bg-slate-100"
            >
              Clip This Campaign
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </dialog>

      <FloatingSearchBar filters={filters} onChange={setFilters} />
    </WorkspaceShell>
  );
}
