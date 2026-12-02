"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Calculator, IndianRupee, Sparkles, TrendingUp } from "lucide-react";
import { calculateCampaignCeilings, calculateWithdrawalBreakdown } from "@/lib/guardrails";
import { formatINRFromPaise, formatViews } from "@/lib/format";

export function BudgetEarningsCalculator() {
  const [mode, setMode] = useState<"brand" | "creator">("brand");

  // Brand inputs
  const [budgetRupees, setBudgetRupees] = useState(100000);
  const [cpmRupees, setCpmRupees] = useState(40);
  const [capPct, setCapPct] = useState(15);

  // Creator inputs
  const [creatorViews, setCreatorViews] = useState(150000);
  const [creatorCpm, setCreatorCpm] = useState(45);

  const capRupees = Math.max(cpmRupees, Math.round((budgetRupees * capPct) / 100));
  const ceilings = calculateCampaignCeilings({
    budgetRupees,
    cpmRupees,
    capRupees,
    isVerifiedBrand: false,
  });

  const creatorGrossPaise = Math.floor((creatorViews / 1000) * creatorCpm * 100);
  const creatorUpi = calculateWithdrawalBreakdown(creatorGrossPaise, false);

  return (
    <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#059669]">
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
            Live INR (₹) Calculator
          </span>
          <h2 className="font-heading mt-2 text-2xl font-extrabold text-[#0F172A]">
            {mode === "brand" ? "Plan your Brand Campaign Budget" : "Estimate Your Clip Earnings"}
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Calculator mode"
          className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "brand"}
            onClick={() => setMode("brand")}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              mode === "brand" ? "bg-[#0A0A0A] text-white shadow-sm" : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            Brand Mode
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "creator"}
            onClick={() => setMode("creator")}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              mode === "creator" ? "bg-[#0A0A0A] text-white shadow-sm" : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            Creator Mode
          </button>
        </div>
      </div>

      {mode === "brand" ? (
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="calc-budget" className="font-semibold text-[#0F172A]">
                  Campaign Budget
                </label>
                <span className="font-mono-num font-bold text-[#2563EB]">
                  {formatINRFromPaise(budgetRupees * 100)}
                </span>
              </div>
              <input
                id="calc-budget"
                type="range"
                min={2000}
                max={500000}
                step={1000}
                value={budgetRupees}
                onChange={(e) => setBudgetRupees(Number(e.target.value))}
                className="mt-2 w-full accent-[#0A0A0A]"
              />
              <div className="font-mono-num mt-1 flex justify-between text-[11px] text-[#475569]">
                <span>₹2,000 min</span>
                <span>₹5,00,000</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="calc-cpm" className="font-semibold text-[#0F172A]">
                  Rate per 1,000 Views (CPM Floor ₹30)
                </label>
                <span className="font-mono-num font-bold text-[#059669]">₹{cpmRupees}/1K</span>
              </div>
              <input
                id="calc-cpm"
                type="range"
                min={30}
                max={200}
                step={5}
                value={cpmRupees}
                onChange={(e) => setCpmRupees(Number(e.target.value))}
                className="mt-2 w-full accent-[#059669]"
              />
              <div className="font-mono-num mt-1 flex justify-between text-[11px] text-[#475569]">
                <span>₹30/1K floor</span>
                <span>₹200/1K</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="calc-cap" className="font-semibold text-[#0F172A]">
                  Max Cap per Clip ({capPct}% of budget)
                </label>
                <span className="font-mono-num font-bold text-[#0F172A]">
                  {formatINRFromPaise(capRupees * 100)}
                </span>
              </div>
              <input
                id="calc-cap"
                type="range"
                min={10}
                max={50}
                step={1}
                value={capPct}
                onChange={(e) => setCapPct(Number(e.target.value))}
                className="mt-2 w-full accent-[#EA580C]"
              />
              <div className="font-mono-num mt-1 flex justify-between text-[11px] text-[#475569]">
                <span>10% (Recommended)</span>
                <span>50% Hard Guardrail Cap</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <div className="grid grid-cols-2 gap-3.5">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-xs font-medium text-[#475569]">Max Paid Views</p>
                <p className="font-mono-num mt-1 text-xl font-bold text-[#0F172A]">
                  {formatViews(ceilings.maxPaidViews)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-xs font-medium text-[#475569]">Max Views / Clip</p>
                <p className="font-mono-num mt-1 text-xl font-bold text-[#0F172A]">
                  {formatViews(ceilings.maxViewsPerClip)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-xs font-medium text-[#475569]">Min Creators Needed</p>
                <p className="font-mono-num mt-1 text-xl font-bold text-[#2563EB]">
                  {ceilings.minCreators} creators
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-xs font-medium text-[#475569]">Platform Fee (10%)</p>
                <p className="font-mono-num mt-1 text-xl font-bold text-[#0F172A]">
                  {formatINRFromPaise(ceilings.platformFeePaise)}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
              <div>
                <p className="text-xs font-medium text-[#475569]">
                  Total Payable (incl. 18% GST on fee)
                </p>
                <p className="font-mono-num text-2xl font-extrabold text-[#059669]">
                  {formatINRFromPaise(ceilings.grandTotalPaise)}
                </p>
              </div>
              <Link
                href="/brand/campaigns/new"
                className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Launch This Campaign
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="creator-views" className="font-semibold text-[#0F172A]">
                  Expected Views Across Reels / Shorts
                </label>
                <span className="font-mono-num font-bold text-[#2563EB]">
                  {formatViews(creatorViews)} views
                </span>
              </div>
              <input
                id="creator-views"
                type="range"
                min={5000}
                max={2000000}
                step={5000}
                value={creatorViews}
                onChange={(e) => setCreatorViews(Number(e.target.value))}
                className="mt-2 w-full accent-[#0A0A0A]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="creator-cpm" className="font-semibold text-[#0F172A]">
                  Campaign Rate (₹/1K views)
                </label>
                <span className="font-mono-num font-bold text-[#059669]">₹{creatorCpm}/1K</span>
              </div>
              <input
                id="creator-cpm"
                type="range"
                min={30}
                max={120}
                step={5}
                value={creatorCpm}
                onChange={(e) => setCreatorCpm(Number(e.target.value))}
                className="mt-2 w-full accent-[#059669]"
              />
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <div className="grid grid-cols-2 gap-3.5">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-xs font-medium text-[#475569]">Gross Clip Earnings</p>
                <p className="font-mono-num mt-1 text-2xl font-extrabold text-[#0F172A]">
                  {formatINRFromPaise(creatorUpi.grossPaise)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-xs font-medium text-[#475569]">Direct UPI Payout (after 5% fee)</p>
                <p className="font-mono-num mt-1 text-2xl font-extrabold text-[#059669]">
                  {formatINRFromPaise(creatorUpi.netPaise)}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                <TrendingUp className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                Thalaiva tier (10M+ views) pays 0% withdrawal fee
              </span>
              <Link
                href="/discover"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <IndianRupee className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Browse Campaigns
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
