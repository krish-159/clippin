"use client";

import React, { useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { CAMPAIGN_CATEGORIES } from "@/lib/guardrails";

export interface DiscoverFilters {
  q: string;
  type: string;
  sort: string;
  model: string;
  category: string;
  budgetBand: string;
  platform: string;
}

export const DEFAULT_FILTERS: DiscoverFilters = {
  q: "",
  type: "ALL",
  sort: "newest",
  model: "ALL",
  category: "ALL",
  budgetBand: "ANY",
  platform: "ALL",
};

const PLACEHOLDERS = [
  "Show me Hindi Reels campaigns",
  "Highest CPM on Shorts",
  "Finance & Tech UGC payouts",
  "Open campaigns with ₹40+/1K",
];

export function FloatingSearchBar({
  filters,
  onChange,
}: {
  filters: DiscoverFilters;
  onChange: (next: DiscoverFilters) => void;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [phIdx, setPhIdx] = useState(0);
  const [catQuery, setCatQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => setPhIdx((i) => (i + 1) % PLACEHOLDERS.length), 3600);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "Tab" &&
        !["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(
          (document.activeElement?.tagName || "").toUpperCase()
        )
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        setDrawerOpen(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setDrawerOpen(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Backspace" && drawerOpen) {
        e.preventDefault();
        onChange(DEFAULT_FILTERS);
      }
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, onChange]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDrawerOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const activeFilterCount = [
    filters.type !== "ALL",
    filters.sort !== "newest",
    filters.model !== "ALL",
    filters.category !== "ALL",
    filters.budgetBand !== "ANY",
    filters.platform !== "ALL",
  ].filter(Boolean).length;

  const filteredCategories = ["ALL", ...CAMPAIGN_CATEGORIES].filter((c) =>
    c.toLowerCase().includes(catQuery.toLowerCase())
  );

  return (
    <div
      ref={containerRef}
      className="fixed bottom-16 left-1/2 z-40 w-[min(94vw,720px)] -translate-x-1/2 md:bottom-5"
    >
      {drawerOpen && (
        <div
          role="region"
          aria-label="Campaign filters"
          className="mb-3 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="font-heading text-sm font-bold text-[#0F172A]">
              Filter Campaigns (6 Facets)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange(DEFAULT_FILTERS)}
                className="rounded-full border border-[#E2E8F0] px-3 py-1 text-xs font-semibold text-[#475569] hover:bg-slate-50"
              >
                ⌘⌫ Clear
              </button>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full p-1 text-[#475569] hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">1. Type</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  { id: "ALL", label: "All" },
                  { id: "CLIPPING", label: "Clipping" },
                  { id: "UGC", label: "UGC" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...filters, type: opt.id })}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      filters.type === opt.id
                        ? "bg-[#0A0A0A] text-white"
                        : "bg-slate-100 text-[#475569]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">2. Sort</p>
              <select
                aria-label="Sort campaigns"
                value={filters.sort}
                onChange={(e) => onChange({ ...filters, sort: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
              >
                <option value="newest">Newest</option>
                <option value="highest_cpm">Highest CPM</option>
                <option value="highest_budget">Highest Budget</option>
                <option value="most_creators">Most Creators</option>
              </select>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">3. Model</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {["ALL", "CPM", "PER_POST", "POOL", "RETAINER"].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChange({ ...filters, model: m })}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      filters.model === m
                        ? "bg-[#0A0A0A] text-white"
                        : "bg-slate-100 text-[#475569]"
                    }`}
                  >
                    {m === "ALL" ? "All" : m.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                4. Category
              </p>
              <input
                type="text"
                placeholder="Search category..."
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs"
              />
              <div className="mt-1.5 flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                {filteredCategories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChange({ ...filters, category: c })}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      filters.category === c
                        ? "bg-[#2563EB] text-white"
                        : "bg-slate-100 text-[#475569]"
                    }`}
                  >
                    {c === "ALL" ? "All" : c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                5. Budget
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  { id: "ANY", label: "Any" },
                  { id: "UNDER_10K", label: "Under ₹10K" },
                  { id: "10K_1L", label: "₹10K – ₹1L" },
                  { id: "1L_PLUS", label: "₹1L+" },
                ].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onChange({ ...filters, budgetBand: b.id })}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      filters.budgetBand === b.id
                        ? "bg-[#0A0A0A] text-white"
                        : "bg-slate-100 text-[#475569]"
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                6. Platform
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  { id: "ALL", label: "All" },
                  { id: "INSTAGRAM", label: "Instagram" },
                  { id: "YOUTUBE", label: "YouTube" },
                  { id: "X", label: "X" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ ...filters, platform: p.id })}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      filters.platform === p.id
                        ? "bg-[#059669] text-white"
                        : "bg-slate-100 text-[#475569]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white/95 px-4 py-2.5 shadow-xl backdrop-blur">
        <Search className="h-4 w-4 shrink-0 text-[#475569]" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          aria-label="Search campaigns"
          value={filters.q}
          onFocus={() => setDrawerOpen(true)}
          onChange={(e) => onChange({ ...filters, q: e.target.value })}
          placeholder={PLACEHOLDERS[phIdx]}
          className="w-full bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 outline-none"
        />
        <button
          type="button"
          onClick={() => setDrawerOpen((o) => !o)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#0F172A] hover:bg-slate-100"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
        </button>
        <kbd className="hidden rounded-full border border-[#E2E8F0] bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#475569] sm:inline-block">
          Tab
        </kbd>
      </div>
    </div>
  );
}
