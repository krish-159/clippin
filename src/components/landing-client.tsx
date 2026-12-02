"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, Play, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { CREATOR_LEVELS, formatViews } from "@/lib/format";
import { BudgetEarningsCalculator } from "./calculator-widget";
import { CampaignCard, CampaignCardData } from "./campaign-card";
import { LiveTicker, TickerItem } from "./live-ticker";
import { PublicNav } from "./public-nav";
import { TopRankingsWidget } from "./top-rankings-widget";

const HERO_CLIPS = [
  { title: "Seekho AI Hacks", views: "4.4M views · Paid", amount: "₹15,000", tag: "IG Reels", grad: "from-slate-900 via-blue-900 to-emerald-800" },
  { title: "boAt Gym Bass Drop", views: "2.5L views · Paid", amount: "₹13,640", tag: "YT Shorts", grad: "from-zinc-900 via-red-900 to-orange-700" },
  { title: "Zerodha SIP 60s", views: "3.4L views · Paid", amount: "₹20,000", tag: "YT Shorts", grad: "from-slate-950 via-sky-900 to-cyan-700" },
  { title: "Kuku FM Thriller", views: "1.4L views · Paid", amount: "₹4,480", tag: "IG Reels", grad: "from-indigo-950 via-purple-900 to-pink-700" },
];

const FAQS = [
  {
    q: "Do I need 10,000+ followers to start earning on clippin.in?",
    a: "No! You need 0 followers to join. Brands pay purely for verified views on your Instagram Reels, YouTube Shorts, or X videos—even on a brand-new clipping page.",
  },
  {
    q: "How fast do UPI withdrawals reach my bank account?",
    a: "Approved CPM earnings settle on a rolling 7-day earning + 3-day hold round into your Available Wallet. Once Available, direct RazorpayX UPI withdrawals (₹10 minimum) arrive within ≤48 hours (often minutes).",
  },
  {
    q: "How does clippin.in protect brands from fake or bot views?",
    a: "Every clip runs through our 11-signal Bot Score engine (0–100) analyzing view-velocity curves, like/share ratios, 1–5 AM IST spikes, and optional OAuth watch-time & India geo insights. Suspicious clips require an unedited native analytics screen recording.",
  },
  {
    q: "What guardrails apply to brand campaigns?",
    a: "To keep creator incentives healthy, campaigns have a ₹2,000 minimum budget, ₹30/1K minimum CPM floor, and a hard 50% max per-clip cap (10–15% recommended). Unspent escrow refunds automatically when a campaign ends.",
  },
];

export function LandingClient({
  campaigns,
  initialTicker,
}: {
  campaigns: CampaignCardData[];
  initialTicker: TickerItem[];
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-dvh bg-[#F8FAFC]">
      <PublicNav />

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-[1280px] px-4 pb-14 pt-10 sm:px-6 lg:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-bold text-[#059669]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
                India&apos;s Short-Form Performance Clipping Marketplace
              </span>

              <h1 className="font-heading mt-5 text-4xl font-extrabold leading-[1.08] text-[#0F172A] sm:text-5xl lg:text-6xl">
                Turn viral <span className="brand-gradient-text">Reels &amp; Shorts</span> into instant INR payouts.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#475569] sm:text-lg">
                Brands fund view-based campaigns in escrow (<span className="font-mono-num font-semibold text-[#0F172A]">₹30–₹100+ / 1K views</span>).
                Creators clip, post, and withdraw directly to any Indian UPI ID.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/discover"
                  className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800"
                >
                  Start Clipping
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/brand/campaigns/new"
                  className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-6 py-3.5 text-sm font-bold text-[#0F172A] transition hover:bg-slate-50"
                >
                  <Sparkles className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  Run a Campaign
                </Link>
              </div>

              {/* 3 Trust Stats */}
              <div className="mt-8 grid grid-cols-3 gap-3 sm:max-w-lg">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                  <p className="font-mono-num text-lg font-extrabold text-[#0F172A] sm:text-xl">0</p>
                  <p className="mt-0.5 text-xs font-medium text-[#475569]">Followers needed</p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                  <p className="font-mono-num text-lg font-extrabold text-[#059669] sm:text-xl">₹10</p>
                  <p className="mt-0.5 text-xs font-medium text-[#475569]">Min UPI withdrawal</p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                  <p className="font-mono-num text-lg font-extrabold text-[#2563EB] sm:text-xl">≤48h</p>
                  <p className="mt-0.5 text-xs font-medium text-[#475569]">Direct to UPI</p>
                </div>
              </div>
            </div>

            {/* Tiled Wall of Paid Short-Form Clips */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {HERO_CLIPS.map((clip, i) => (
                <div
                  key={clip.title}
                  className={`relative aspect-[9/13] overflow-hidden rounded-3xl bg-gradient-to-br ${clip.grad} p-4 text-white shadow-lg ${
                    i % 2 === 1 ? "sm:translate-y-4" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold backdrop-blur">
                      {clip.tag}
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 backdrop-blur">
                      <Play className="h-3.5 w-3.5 fill-white" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="absolute inset-x-4 bottom-4">
                    <span className="font-mono-num inline-block rounded-full bg-[#10B981] px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950">
                      {clip.amount} Paid
                    </span>
                    <p className="font-heading mt-2 text-sm font-bold leading-snug">{clip.title}</p>
                    <p className="font-mono-num mt-0.5 text-[11px] text-slate-200">{clip.views}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Budget & Earnings Calculator */}
        <section id="how-it-works" className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
          <BudgetEarningsCalculator />
        </section>

        {/* Live Campaigns + Happening Now + Top 3 Podium */}
        <section className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-heading text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
                Live Brand Campaigns
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                No login wall — inspect budgets, CPM rates, and live creator payouts right now.
              </p>
            </div>
            <Link
              href="/discover"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:bg-slate-50"
            >
              Explore all campaigns <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="grid gap-5 sm:grid-cols-2">
              {campaigns.slice(0, 4).map((c) => (
                <CampaignCard key={c.id} campaign={c} />
              ))}
            </div>

            <div className="space-y-4">
              <LiveTicker initialEvents={initialTicker} />
              <TopRankingsWidget />
            </div>
          </div>
        </section>

        {/* 6-Tier Creator Levels Strip */}
        <section className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
          <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#2563EB]">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  6-Tier Creator Progression
                </span>
                <h2 className="font-heading mt-2 text-2xl font-extrabold text-[#0F172A]">
                  Level up from Junior Artist to Thalaiva
                </h2>
              </div>
              <Link href="/leaderboard" className="text-sm font-bold text-[#2563EB] hover:underline">
                View Leaderboard →
              </Link>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              {CREATOR_LEVELS.map((lvl) => (
                <div
                  key={lvl.tier}
                  className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                >
                  <div>
                    <span
                      className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: lvl.badgeColor }}
                    >
                      Tier {lvl.tier}
                    </span>
                    <h3 className="font-heading mt-2 text-sm font-extrabold text-[#0F172A]">
                      {lvl.name}
                    </h3>
                    <p className="font-mono-num mt-0.5 text-xs font-semibold text-[#059669]">
                      {lvl.minViews === 0 ? "0+" : formatViews(lvl.minViews, true)} views
                    </p>
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-[#475569]">{lvl.perks}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="mx-auto max-w-[900px] px-4 py-10 sm:px-6">
          <h2 className="font-heading text-center text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <div className="mt-6 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left text-sm font-bold text-[#0F172A] sm:text-base"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#475569] transition ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-8">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#475569] sm:px-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
            <span>
              clippin.in · Integer-paise double-entry escrow · AWS ap-south-1 (Mumbai) ready · DPDP 2023 aligned
            </span>
          </div>
          <div className="flex items-center gap-4 font-semibold">
            <span className="inline-flex items-center gap-1 text-[#059669]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              RazorpayX UPI
            </span>
            <Link href="/discover" className="hover:text-[#0F172A]">Discover</Link>
            <Link href="/feed" className="hover:text-[#0F172A]">Community Feed</Link>
            <Link href="/brand/onboarding" className="hover:text-[#0F172A]">For Brands</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
