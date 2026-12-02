"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Rocket,
  ShieldAlert,
} from "lucide-react";
import { formatINRFromPaise, formatViews } from "@/lib/format";
import {
  CAMPAIGN_CATEGORIES,
  CAMPAIGN_LANGUAGES,
  calculateCampaignCeilings,
} from "@/lib/guardrails";
import { CampaignCard } from "@/components/campaign-card";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

const THUMB_PRESETS = [
  { label: "Education / Tech", url: "/thumbnails/seekho.svg" },
  { label: "D2C / Audio", url: "/thumbnails/boat.svg" },
  { label: "Finance / SaaS", url: "/thumbnails/zerodha.svg" },
  { label: "Podcasts / Audio", url: "/thumbnails/kukufm.svg" },
  { label: "Gaming / Esports", url: "/thumbnails/bgmi.svg" },
  { label: "Lifestyle / UGC", url: "/thumbnails/minimalist.svg" },
];

export default function NewCampaignWizardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { openAuthModal, pushToast } = useAppUI();

  const { data: me } = useQuery<{
    user: {
      id: string;
      name: string;
      organizations: Array<{ id: string; name: string; isVerified: boolean }>;
    } | null;
  }>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const org = me?.user?.organizations?.[0];

  const [step, setStep] = useState(1);

  // Step 1
  const [model, setModel] = useState<"CPM" | "PER_POST" | "POOL" | "RETAINER">("CPM");
  const [format, setFormat] = useState<"CLIPPING" | "UGC" | "SOUND" | "LOGO">("CLIPPING");

  // Step 2
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [language, setLanguage] = useState<string>("Hinglish");
  const [category, setCategory] = useState<string>("Education");
  const [thumbnailUrl, setThumbnailUrl] = useState(THUMB_PRESETS[0].url);
  const [refUrl, setRefUrl] = useState("https://drive.google.com/drive/folders/raw-footage");
  const [refLabel, setRefLabel] = useState("Raw Footage & Brand Kit");
  const [checklistText, setChecklistText] = useState(
    "Hook viewer in first 3 seconds\nInclude 1080p Hinglish subtitles\nAdd brand end-card"
  );
  const [mandatoryTags, setMandatoryTags] = useState("#ad, #collab");
  const [prohibitedClaims, setProhibitedClaims] = useState("Guaranteed income");
  const [hookAngles, setHookAngles] = useState("3 hacks nobody talks about");
  const [promoCode, setPromoCode] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");

  // Step 3
  const [platforms, setPlatforms] = useState<Array<"INSTAGRAM" | "YOUTUBE" | "X">>([
    "INSTAGRAM",
    "YOUTUBE",
  ]);
  const [cpmRupees, setCpmRupees] = useState(40);
  const [minViews, setMinViews] = useState(1000);
  const [budgetRupees, setBudgetRupees] = useState(50000);
  const [capRupees, setCapRupees] = useState(7500);
  const [accessMode, setAccessMode] = useState<"OPEN" | "APPLICATION" | "PRIVATE">("APPLICATION");
  const [requirePreApproval, setRequirePreApproval] = useState(false);
  const [requireOAuthAnalytics, setRequireOAuthAnalytics] = useState(false);
  const [botThreshold, setBotThreshold] = useState(70);
  const [endsAt, setEndsAt] = useState(
    new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10)
  );

  // Step 5 state
  const [createdCampaignId, setCreatedCampaignId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ceilings = calculateCampaignCeilings({
    budgetRupees,
    cpmRupees,
    capRupees,
    isVerifiedBrand: org?.isVerified,
  });

  const capRatio = budgetRupees > 0 ? capRupees / budgetRupees : 1;
  const guardrailError =
    budgetRupees < 2000
      ? "Minimum campaign budget is ₹2,000."
      : cpmRupees < 30
        ? "Minimum rate floor is ₹30 per 1,000 views."
        : capRatio > 0.5
          ? `Per-clip cap (${formatINRFromPaise(capRupees * 100)}) exceeds 50% of budget! Hard rejected.`
          : null;

  const capRecommendationWarning = !guardrailError && capRatio > 0.15;

  function togglePlatform(p: "INSTAGRAM" | "YOUTUBE" | "X") {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  }

  async function handleSaveDraftAndNext() {
    if (!me?.user) {
      openAuthModal("/brand/campaigns/new");
      return;
    }
    if (!org) {
      pushToast("Complete Brand onboarding first.", "error");
      router.push("/brand/onboarding");
      return;
    }
    if (guardrailError) {
      pushToast(guardrailError, "error");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          goal,
          language,
          category,
          thumbnailUrl,
          model,
          format,
          accessMode,
          platforms,
          cpmRupees,
          minViews,
          capRupees,
          budgetRupees,
          botThreshold,
          requirePreApproval,
          requireOAuthAnalytics,
          endsAt,
          promoCode,
          trackingUrl,
          referenceLinks: refUrl ? [{ label: refLabel || "Footage", url: refUrl }] : [],
          requirements: {
            checklist: checklistText
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
            mandatoryTags: mandatoryTags
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            prohibitedClaims: prohibitedClaims
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            hookAngles: hookAngles
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || "Could not create campaign draft", "error");
      } else {
        setCreatedCampaignId(data.campaign.id);
        setStep(5);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleFundAndLaunch() {
    if (!createdCampaignId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/campaigns/${createdCampaignId}/fund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mock_confirm" }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || "Escrow funding failed", "error");
      } else {
        pushToast("Escrow funded & campaign is LIVE!", "success");
        await queryClient.invalidateQueries({ queryKey: ["discover-campaigns"] });
        router.push(`/campaigns/${createdCampaignId}`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
                5-Step Campaign Launch Wizard
              </h1>
              <p className="mt-1 text-xs text-[#475569]">
                Nothing goes live until Razorpay escrow is funded. Draft guardrails enforce ₹30/1K floor, ₹2,000 min budget, and ≤50% clip cap.
              </p>
            </div>
            <span className="font-mono-num rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#059669]">
              Step {step} of 5
            </span>
          </div>

          <div className="mt-4 grid grid-cols-5 gap-2">
            {["1. Model", "2. Brief", "3. Guardrails", "4. Preview", "5. Escrow"].map((label, i) => (
              <div
                key={label}
                className={`rounded-full py-1.5 text-center text-[11px] font-bold ${
                  step === i + 1
                    ? "bg-[#0A0A0A] text-white"
                    : step > i + 1
                      ? "bg-[#ECFDF5] text-[#059669]"
                      : "bg-slate-100 text-[#475569]"
                }`}
              >
                {label}
              </div>
            ))}
          </div>
        </header>

        {!org && me?.user && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Register your Brand profile first before launching:{" "}
            <Link href="/brand/onboarding" className="font-bold underline">
              Go to Brand Onboarding →
            </Link>
          </div>
        )}

        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                  Payout Model (Locked once LIVE)
                </h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {[
                    { id: "CPM", title: "CPM (Pay Per 1K Views)", desc: "Pay ₹30+ per 1,000 verified views up to per-clip cap." },
                    { id: "PER_POST", title: "Per Post Fixed", desc: "Fixed INR bounty per qualifying Reel or Short." },
                    { id: "POOL", title: "Prize Pool", desc: "Fixed total prize pool split across top verified views." },
                    { id: "RETAINER", title: "Monthly Retainer", desc: "Predictable weekly clip volume with vetted creators." },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setModel(m.id as typeof model)}
                      className={`rounded-2xl border p-4 text-left transition ${
                        model === m.id
                          ? "border-[#0A0A0A] bg-slate-50 ring-1 ring-[#0A0A0A]"
                          : "border-[#E2E8F0] hover:border-slate-300"
                      }`}
                    >
                      <p className="text-sm font-bold text-[#0F172A]">{m.title}</p>
                      <p className="mt-1 text-xs text-[#475569]">{m.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                  Content Format
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(["CLIPPING", "UGC", "SOUND", "LOGO"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormat(f)}
                      className={`rounded-2xl border px-4 py-3 text-xs font-extrabold ${
                        format === f
                          ? "border-[#0A0A0A] bg-[#0A0A0A] text-white"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="wiz-title" className="block text-xs font-bold text-[#0F172A]">
                  Campaign Title *
                </label>
                <input
                  id="wiz-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Seekho App — Productivity Hacks Clips"
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="wiz-goal" className="block text-xs font-bold text-[#0F172A]">
                  1-Sentence Campaign Goal *
                </label>
                <input
                  id="wiz-goal"
                  type="text"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="e.g. Clip punchy 35s Hinglish productivity tips from our YouTube podcasts."
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="wiz-lang" className="block text-xs font-bold text-[#0F172A]">
                  Language
                </label>
                <select
                  id="wiz-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm"
                >
                  {CAMPAIGN_LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="wiz-cat" className="block text-xs font-bold text-[#0F172A]">
                  Category
                </label>
                <select
                  id="wiz-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm"
                >
                  {CAMPAIGN_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <p className="text-xs font-bold text-[#0F172A]">16:9 Thumbnail Preset</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {THUMB_PRESETS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setThumbnailUrl(p.url)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        thumbnailUrl === p.url
                          ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                          : "border-[#E2E8F0] text-[#475569]"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="wiz-ref-label" className="block text-xs font-bold text-[#0F172A]">
                  Footage / Asset Label
                </label>
                <input
                  id="wiz-ref-label"
                  type="text"
                  value={refLabel}
                  onChange={(e) => setRefLabel(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="wiz-ref-url" className="block text-xs font-bold text-[#0F172A]">
                  Drive / YouTube / S3 URL
                </label>
                <input
                  id="wiz-ref-url"
                  type="url"
                  value={refUrl}
                  onChange={(e) => setRefUrl(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="wiz-promo" className="block text-xs font-bold text-[#0F172A]">
                  Promo Code (Optional Conversion Tracking)
                </label>
                <input
                  id="wiz-promo"
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="e.g. CLIP40"
                  className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="wiz-track" className="block text-xs font-bold text-[#0F172A]">
                  UTM Tracking URL (Optional)
                </label>
                <input
                  id="wiz-track"
                  type="url"
                  value={trackingUrl}
                  onChange={(e) => setTrackingUrl(e.target.value)}
                  placeholder="https://brand.in?utm_source=clippin"
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="wiz-checklist" className="block text-xs font-bold text-[#0F172A]">
                  Structured Brief Requirements (1 per line — reviewers can only reject against these)
                </label>
                <textarea
                  id="wiz-checklist"
                  rows={3}
                  value={checklistText}
                  onChange={(e) => setChecklistText(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="wiz-tags" className="block text-xs font-bold text-[#0F172A]">
                  Mandatory ASCI Tags
                </label>
                <input
                  id="wiz-tags"
                  type="text"
                  value={mandatoryTags}
                  onChange={(e) => setMandatoryTags(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="wiz-banned" className="block text-xs font-bold text-[#0F172A]">
                  Prohibited Claims
                </label>
                <input
                  id="wiz-banned"
                  type="text"
                  value={prohibitedClaims}
                  onChange={(e) => setProhibitedClaims(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="wiz-hooks" className="block text-xs font-bold text-[#0F172A]">
                  Suggested Hook Angles (1 per line)
                </label>
                <input
                  id="wiz-hooks"
                  type="text"
                  value={hookAngles}
                  onChange={(e) => setHookAngles(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-bold text-[#0F172A]">Target Platforms</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(["INSTAGRAM", "YOUTUBE", "X"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => togglePlatform(p)}
                      className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                        platforms.includes(p)
                          ? "bg-[#0A0A0A] text-white"
                          : "border border-[#E2E8F0] text-[#475569]"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="wiz-budget" className="block text-xs font-bold text-[#0F172A]">
                    Total Campaign Budget (₹2,000 min)
                  </label>
                  <input
                    id="wiz-budget"
                    type="number"
                    min={2000}
                    max={500000}
                    value={budgetRupees}
                    onChange={(e) => setBudgetRupees(Number(e.target.value))}
                    className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label htmlFor="wiz-cpm" className="block text-xs font-bold text-[#0F172A]">
                    Rate per 1K Views (₹30 floor)
                  </label>
                  <input
                    id="wiz-cpm"
                    type="number"
                    min={30}
                    value={cpmRupees}
                    onChange={(e) => setCpmRupees(Number(e.target.value))}
                    className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label htmlFor="wiz-cap" className="block text-xs font-bold text-[#0F172A]">
                    Max Cap per Clip (≤50% of budget)
                  </label>
                  <input
                    id="wiz-cap"
                    type="number"
                    min={100}
                    value={capRupees}
                    onChange={(e) => setCapRupees(Number(e.target.value))}
                    className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label htmlFor="wiz-minviews" className="block text-xs font-bold text-[#0F172A]">
                    Min Views Bar per Clip
                  </label>
                  <input
                    id="wiz-minviews"
                    type="number"
                    min={100}
                    value={minViews}
                    onChange={(e) => setMinViews(Number(e.target.value))}
                    className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label htmlFor="wiz-access" className="block text-xs font-bold text-[#0F172A]">
                    Access Mode
                  </label>
                  <select
                    id="wiz-access"
                    value={accessMode}
                    onChange={(e) => setAccessMode(e.target.value as typeof accessMode)}
                    className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-semibold"
                  >
                    <option value="OPEN">OPEN (Instant Join)</option>
                    <option value="APPLICATION">APPLICATION (Brand Accepts)</option>
                    <option value="PRIVATE">PRIVATE (Invite Link Only)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="wiz-end" className="block text-xs font-bold text-[#0F172A]">
                    Campaign End Date
                  </label>
                  <input
                    id="wiz-end"
                    type="date"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="wiz-bot" className="block text-xs font-bold text-[#0F172A]">
                    Bot-Score Auto-Flag Threshold ({botThreshold}/100)
                  </label>
                  <input
                    id="wiz-bot"
                    type="range"
                    min={30}
                    max={95}
                    value={botThreshold}
                    onChange={(e) => setBotThreshold(Number(e.target.value))}
                    className="mt-3 w-full accent-[#EA580C]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <label className="flex items-center gap-2 font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={requirePreApproval}
                    onChange={(e) => setRequirePreApproval(e.target.checked)}
                    className="h-4 w-4 accent-[#0A0A0A]"
                  />
                  Require Draft Pre-Approval
                </label>
                <label className="flex items-center gap-2 font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={requireOAuthAnalytics}
                    onChange={(e) => setRequireOAuthAnalytics(e.target.checked)}
                    className="h-4 w-4 accent-[#0A0A0A]"
                  />
                  Mandate OAuth Owner-Level Analytics
                </label>
              </div>

              {guardrailError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800"
                >
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{guardrailError}</span>
                </div>
              )}

              {capRecommendationWarning && (
                <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Per-clip cap is {Math.round(capRatio * 100)}% of budget. We recommend 10–15% so multiple creators share upside.
                  </span>
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#475569]">
                  Live Discover Card Preview
                </p>
                <CampaignCard
                  campaign={{
                    id: "preview",
                    title: title || "Your Brand Campaign Title",
                    thumbnailUrl,
                    model,
                    format,
                    cpmPaise: cpmRupees * 100,
                    capPaise: capRupees * 100,
                    budgetPaise: budgetRupees * 100,
                    spentPaise: 0,
                    platforms,
                    isFeatured: false,
                    createdAt: new Date().toISOString(),
                    org: {
                      name: org?.name || "Your Brand",
                      isVerified: org?.isVerified ?? false,
                      category,
                    },
                    _count: { memberships: 0, submissions: 0 },
                  }}
                />
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
                <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                  Live Ceiling &amp; Fee Breakdown
                </h2>
                <dl className="mt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">Max Paid Views</dt>
                    <dd className="font-mono-num font-bold">{formatViews(ceilings.maxPaidViews)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">Max Views per Clip</dt>
                    <dd className="font-mono-num font-bold">{formatViews(ceilings.maxViewsPerClip)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">Min Creators to Spend Budget</dt>
                    <dd className="font-mono-num font-bold">{ceilings.minCreators} creators</dd>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2.5">
                    <dt className="text-[#475569]">Escrow Campaign Budget</dt>
                    <dd className="font-mono-num font-bold">{formatINRFromPaise(ceilings.budgetPaise)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">Platform Fee ({ceilings.feePct}%)</dt>
                    <dd className="font-mono-num font-bold">{formatINRFromPaise(ceilings.platformFeePaise)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569]">GST (18% on fee)</dt>
                    <dd className="font-mono-num font-bold">{formatINRFromPaise(ceilings.gstOnFeePaise)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-extrabold">
                    <dt className="text-[#0F172A]">Grand Total Payable</dt>
                    <dd className="font-mono-num text-[#059669]">
                      {formatINRFromPaise(ceilings.grandTotalPaise)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="mx-auto max-w-md py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#059669]">
                <CreditCard className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="font-heading mt-4 text-xl font-extrabold text-[#0F172A]">
                Fund Escrow &amp; Go Live
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                Total Escrow Payable:{" "}
                <strong className="font-mono-num text-[#0F172A]">
                  {formatINRFromPaise(ceilings.grandTotalPaise)}
                </strong>
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Credits <span className="font-mono-num">BRAND_ESCROW</span> atomically and emits a live event to{" "}
                <span className="font-bold">HAPPENING NOW</span>.
              </p>

              <button
                type="button"
                disabled={busy}
                onClick={handleFundAndLaunch}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-6 py-3.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Rocket className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                {busy
                  ? "Funding Escrow..."
                  : "Simulate Razorpay Payment Success & Launch (Mock Mode)"}
              </button>
            </div>
          )}

          {/* Wizard Navigation Footer */}
          {step < 5 && (
            <div className="mt-8 flex items-center justify-between border-t border-[#E2E8F0] pt-5">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#0F172A] disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>

              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 2 && (title.trim().length < 5 || goal.trim().length < 10)) {
                      pushToast("Enter a campaign title (5+ chars) and goal (10+ chars).", "error");
                      return;
                    }
                    if (step === 3 && guardrailError) {
                      pushToast(guardrailError, "error");
                      return;
                    }
                    setStep((s) => s + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Continue
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveDraftAndNext}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  {busy ? "Saving Draft..." : "Save Draft & Proceed to Escrow"}
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </WorkspaceShell>
  );
}
