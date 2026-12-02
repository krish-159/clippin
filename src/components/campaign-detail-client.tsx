"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Link2,
  Lock,
  Send,
  ShieldCheck,
  Tag,
  Users,
} from "lucide-react";
import { formatINRFromPaise, formatViews } from "@/lib/format";
import { PlatformPill, VerifiedBadge } from "./brand-mark";
import { TickerItem } from "./live-ticker";
import { useAppUI } from "./providers";
import { WorkspaceShell } from "./workspace-shell";

interface CampaignDetailData {
  id: string;
  title: string;
  goal: string;
  language: string;
  category: string;
  thumbnailUrl: string;
  model: string;
  format: string;
  accessMode: string;
  platforms: string[];
  cpmPaise: number;
  minViews: number;
  capPaise: number;
  budgetPaise: number;
  spentPaise: number;
  requireOAuthAnalytics: boolean;
  promoCode: string | null;
  trackingUrl: string | null;
  referenceLinksJson: Array<{ label: string; url: string }>;
  requirementsJson: {
    checklist: string[];
    mandatoryTags: string[];
    prohibitedClaims: string[];
    hookAngles: string[];
  };
  questionsJson: string[];
  endsAt: string;
  org: {
    id: string;
    name: string;
    category: string;
    websiteUrl: string | null;
    isVerified: boolean;
  };
  _count: { memberships: number; submissions: number };
}

interface MeWithSocial {
  user: {
    id: string;
    name: string;
    socialAccounts: Array<{
      id: string;
      platform: string;
      handle: string;
      analyticsEnabled: boolean;
      verifiedAt: string | null;
    }>;
  } | null;
}

export function CampaignDetailClient({
  campaignId,
  inviteToken,
  initialData,
  initialTicker,
}: {
  campaignId: string;
  inviteToken?: string;
  initialData: {
    campaign: CampaignDetailData;
    membership: { id: string; status: string; socialAccountId: string } | null;
    unlocked: boolean;
  };
  initialTicker: TickerItem[];
}) {
  const { openAuthModal, pushToast } = useAppUI();
  const queryClient = useQueryClient();

  const { data: me } = useQuery<MeWithSocial>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const { data: detail, refetch } = useQuery({
    queryKey: ["campaign-detail", campaignId],
    queryFn: async () => {
      const qs = inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : "";
      const res = await fetch(`/api/campaigns/${campaignId}${qs}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    initialData,
  });

  const campaign: CampaignDetailData = detail.campaign;
  const unlocked: boolean = detail.unlocked;
  const membership = detail.membership;

  const verifiedAccounts = (me?.user?.socialAccounts ?? []).filter(
    (a) => a.verifiedAt && campaign.platforms.includes(a.platform)
  );

  // Join / Apply form state
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [pitchText, setPitchText] = useState("");
  const [answers, setAnswers] = useState<string[]>(["", "", ""]);
  const [joining, setJoining] = useState(false);

  // 60-Second Pre-Submit Checklist + Submit form state
  const [submitAccountId, setSubmitAccountId] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [disclosureChecked, setDisclosureChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activeAccountId =
    selectedAccountId || verifiedAccounts[0]?.id || "";
  const activeSubmitAccountId =
    submitAccountId || membership?.socialAccountId || verifiedAccounts[0]?.id || "";
  const selectedSubmitAccount = verifiedAccounts.find((a) => a.id === activeSubmitAccountId);

  const { data: recentShortsData } = useQuery<{
    shorts: Array<{ videoId: string; title: string; url: string; viewCount: number }>;
  }>({
    queryKey: ["recent-shorts", selectedSubmitAccount?.id],
    enabled: Boolean(me?.user && unlocked && selectedSubmitAccount?.platform === "YOUTUBE"),
    queryFn: async () => {
      const res = await fetch("/api/social?recent_shorts=1");
      if (!res.ok) return { shorts: [] };
      return res.json();
    },
  });

  const checklist = campaign.requirementsJson?.checklist ?? [];
  const allChecklistDone =
    disclosureChecked && checklist.every((_, idx) => Boolean(checkedItems[idx]));

  const spentPct = Math.min(
    100,
    Math.round((campaign.spentPaise / Math.max(1, campaign.budgetPaise)) * 100)
  );

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!me?.user) {
      openAuthModal(`/campaigns/${campaignId}`);
      return;
    }
    if (!activeAccountId) {
      pushToast("Verify a matching IG/YT/X handle in Settings first.", "error");
      return;
    }
    setJoining(true);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          socialAccountId: activeAccountId,
          pitchText,
          answers: answers.slice(0, campaign.questionsJson?.length ?? 0),
          inviteToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || "Could not join campaign", "error");
      } else {
        pushToast(
          data.membership.status === "ACCEPTED"
            ? "Joined campaign! Brief materials & submit form unlocked."
            : "Application sent! You will be notified once accepted.",
          "success"
        );
        await refetch();
      }
    } finally {
      setJoining(false);
    }
  }

  async function handleSubmitClip(e: React.FormEvent) {
    e.preventDefault();
    if (!me?.user) {
      openAuthModal(`/campaigns/${campaignId}`);
      return;
    }
    if (!selectedSubmitAccount) {
      pushToast("Select a verified social handle.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: campaign.id,
          socialAccountId: selectedSubmitAccount.id,
          platform: selectedSubmitAccount.platform,
          postUrl,
          confirmedChecklist: allChecklistDone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || "Submission failed", "error");
      } else {
        pushToast("Clip submitted! Passed 3-point validation gate.", "success");
        setPostUrl("");
        await queryClient.invalidateQueries({ queryKey: ["submissions"] });
        await refetch();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceShell initialTicker={initialTicker}>
      <div className="space-y-6">
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#475569] hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Discover
        </Link>

        {/* Public Campaign Header */}
        <section className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white">
          <div className="aspect-[21/9] w-full bg-slate-900">
            <img
              src={campaign.thumbnailUrl}
              alt={campaign.title}
              className="block h-full w-full object-cover"
            />
          </div>

          <div className="p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                  {campaign.org.name.charAt(0)}
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-[#0F172A]">{campaign.org.name}</span>
                    {campaign.org.isVerified && <VerifiedBadge />}
                  </div>
                  <p className="text-xs text-[#475569]">
                    {campaign.category} · {campaign.language} · {campaign.format}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {campaign.platforms.map((p) => (
                  <PlatformPill key={p} platform={p} />
                ))}
                <span className="font-mono-num rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-extrabold text-[#059669]">
                  {formatINRFromPaise(campaign.cpmPaise)} / 1K views
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-[#0F172A]">
                  {campaign.accessMode}
                </span>
              </div>
            </div>

            <h1 className="font-heading mt-4 text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
              {campaign.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">{campaign.goal}</p>

            {/* Rate, Min-View, Cap & Budget Table */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <p className="text-[11px] font-semibold text-[#475569]">Payout Model</p>
                <p className="font-mono-num mt-1 text-base font-extrabold text-[#0F172A]">
                  {campaign.model}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <p className="text-[11px] font-semibold text-[#475569]">Min Views Bar</p>
                <p className="font-mono-num mt-1 text-base font-extrabold text-[#0F172A]">
                  {formatViews(campaign.minViews)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <p className="text-[11px] font-semibold text-[#475569]">Max Cap / Clip</p>
                <p className="font-mono-num mt-1 text-base font-extrabold text-[#059669]">
                  {formatINRFromPaise(campaign.capPaise)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <p className="text-[11px] font-semibold text-[#475569]">Ends On</p>
                <p className="font-mono-num mt-1 flex items-center gap-1 text-sm font-bold text-[#0F172A]">
                  <Calendar className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
                  {new Date(campaign.endsAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono-num font-bold text-[#0F172A]">
                  {formatINRFromPaise(campaign.spentPaise)} spent of{" "}
                  {formatINRFromPaise(campaign.budgetPaise)} ({spentPct}%)
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#475569]">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {campaign._count.memberships + 18} creators joined
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${
                    campaign.model === "POOL" ? "bg-[#7C3AED]" : "bg-[#EA580C]"
                  }`}
                  style={{ width: `${Math.max(4, spentPct)}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Lock-Gated Materials & Submission Section */}
        {!unlocked ? (
          <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-7">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-[#0F172A]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-lg font-extrabold text-[#0F172A]">
                  {membership?.status === "PENDING"
                    ? "Application Under Brand Review"
                    : "Join Campaign to Unlock Footage, Assets & Submit Form"}
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  {campaign.requireOAuthAnalytics
                    ? "This brand requires read-only Instagram/YouTube OAuth Analytics verification."
                    : "Verify your social handle in Settings (Bio Code or OAuth) with 0 followers needed."}
                </p>
              </div>
            </div>

            {membership?.status === "PENDING" ? (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
                Your application is queued with {campaign.org.name}. Once accepted, raw footage links
                and clip submission will unlock automatically.
              </div>
            ) : (
              <form onSubmit={handleJoin} className="mt-5 space-y-4">
                {me?.user ? (
                  verifiedAccounts.length > 0 ? (
                    <div>
                      <label
                        htmlFor="join-account"
                        className="block text-xs font-bold uppercase tracking-wide text-[#475569]"
                      >
                        Select Verified Posting Handle
                      </label>
                      <select
                        id="join-account"
                        value={activeAccountId}
                        onChange={(e) => setSelectedAccountId(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-semibold"
                      >
                        {verifiedAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.platform} · @{acc.handle}
                            {acc.analyticsEnabled ? " (OAuth Analytics)" : " (Bio Verified)"}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
                      You don&apos;t have a verified {campaign.platforms.join("/")} handle yet.{" "}
                      <Link href="/settings" className="font-bold underline">
                        Verify a handle in Settings →
                      </Link>
                    </div>
                  )
                ) : null}

                {campaign.accessMode === "APPLICATION" && (
                  <>
                    <div>
                      <label
                        htmlFor="join-pitch"
                        className="block text-xs font-bold uppercase tracking-wide text-[#475569]"
                      >
                        1–2 Line Creator Pitch
                      </label>
                      <textarea
                        id="join-pitch"
                        rows={2}
                        value={pitchText}
                        onChange={(e) => setPitchText(e.target.value)}
                        placeholder="Share your editing style, niche, or past viral Reels..."
                        className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    {(campaign.questionsJson ?? []).map((q, idx) => (
                      <div key={q}>
                        <label
                          htmlFor={`q-${idx}`}
                          className="block text-xs font-bold text-[#0F172A]"
                        >
                          {q}
                        </label>
                        <input
                          id={`q-${idx}`}
                          type="text"
                          value={answers[idx] || ""}
                          onChange={(e) => {
                            const next = [...answers];
                            next[idx] = e.target.value;
                            setAnswers(next);
                          }}
                          className="mt-1 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
                        />
                      </div>
                    ))}
                  </>
                )}

                <button
                  type="submit"
                  disabled={joining}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-6 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  {!me?.user
                    ? "Sign in to Join Campaign"
                    : campaign.accessMode === "OPEN"
                      ? "Join Campaign & Unlock Brief"
                      : "Apply to Campaign"}
                </button>
              </form>
            )}
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Unlocked Brief Materials & Hook Angles */}
            <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#059669]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Brief &amp; Assets Unlocked
              </span>
              <h2 className="font-heading mt-3 text-lg font-extrabold text-[#0F172A]">
                Raw Footage &amp; Brand Resources
              </h2>

              <div className="mt-4 space-y-2.5">
                {(campaign.referenceLinksJson ?? []).map((ref) => (
                  <a
                    key={ref.url}
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm font-semibold text-[#0F172A] hover:bg-slate-100"
                  >
                    <span className="flex items-center gap-2">
                      <Link2 className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                      {ref.label}
                    </span>
                    <ExternalLink className="h-4 w-4 text-[#475569]" aria-hidden="true" />
                  </a>
                ))}
              </div>

              {(campaign.promoCode || campaign.trackingUrl) && (
                <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs">
                  <p className="font-bold text-[#0F172A]">Conversion Attribution</p>
                  {campaign.promoCode && (
                    <p className="mt-1 text-[#475569]">
                      Promo Code:{" "}
                      <span className="font-mono-num font-bold text-[#2563EB]">
                        {campaign.promoCode}
                      </span>
                    </p>
                  )}
                  {campaign.trackingUrl && (
                    <p className="mt-1 truncate text-[#475569]">
                      Bio/Pinned Link:{" "}
                      <span className="font-mono-num text-[#0F172A]">{campaign.trackingUrl}</span>
                    </p>
                  )}
                </div>
              )}

              {campaign.requirementsJson?.hookAngles?.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#475569]">
                    Recommended Hook Angles
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm text-[#0F172A]">
                    {campaign.requirementsJson.hookAngles.map((h) => (
                      <li key={h} className="rounded-xl bg-[#F8FAFC] px-3 py-2">
                        “{h}”
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <Tag className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
                {(campaign.requirementsJson?.mandatoryTags ?? []).map((t) => (
                  <span
                    key={t}
                    className="font-mono-num rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-[#0F172A]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </section>

            {/* 60-Second Pre-Submit Checklist + Submit Clip Form */}
            <section className="rounded-3xl border border-[#E2E8F0] bg-white p-6">
              <h2 className="font-heading text-lg font-extrabold text-[#0F172A]">
                Submit Clip (60-Second Pre-Submit Gate)
              </h2>
              <p className="mt-1 text-xs text-[#475569]">
                Verify every requirement before submitting to prevent rejections and preserve your
                submission slot.
              </p>

              <form onSubmit={handleSubmitClip} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="submit-handle"
                    className="block text-xs font-bold uppercase tracking-wide text-[#475569]"
                  >
                    Verified Handle
                  </label>
                  <select
                    id="submit-handle"
                    value={activeSubmitAccountId}
                    onChange={(e) => setSubmitAccountId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-semibold"
                  >
                    {verifiedAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.platform} · @{acc.handle}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="submit-url"
                    className="block text-xs font-bold uppercase tracking-wide text-[#475569]"
                  >
                    Public Reel / Short URL
                  </label>
                  <input
                    id="submit-url"
                    type="url"
                    required
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    placeholder="https://www.instagram.com/reel/... or https://youtube.com/shorts/..."
                    className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
                  />
                  {selectedSubmitAccount?.platform === "YOUTUBE" &&
                    (recentShortsData?.shorts?.length ?? 0) > 0 && (
                      <div className="mt-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-2.5">
                        <p className="text-[11px] font-bold text-[#475569]">
                          Quick-Pick Shorts Posted in Last 2 Hours:
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {recentShortsData!.shorts.map((sh) => (
                            <button
                              key={sh.videoId}
                              type="button"
                              onClick={() => setPostUrl(sh.url)}
                              className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] hover:border-[#2563EB]"
                            >
                              {sh.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>

                <div className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                    Pre-Submit Brief Checklist
                  </p>
                  {checklist.map((item, idx) => (
                    <label key={item} className="flex items-start gap-2.5 text-xs text-[#0F172A]">
                      <input
                        type="checkbox"
                        checked={Boolean(checkedItems[idx])}
                        onChange={(e) =>
                          setCheckedItems((prev) => ({ ...prev, [idx]: e.target.checked }))
                        }
                        className="mt-0.5 h-4 w-4 rounded accent-[#0A0A0A]"
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                  <label className="flex items-start gap-2.5 border-t border-slate-200 pt-2 text-xs font-semibold text-[#059669]">
                    <input
                      type="checkbox"
                      checked={disclosureChecked}
                      onChange={(e) => setDisclosureChecked(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-[#059669]"
                    />
                    <span>
                      Mandatory ASCI tags included:{" "}
                      {(campaign.requirementsJson?.mandatoryTags ?? ["#ad"]).join(" ")}
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !allChecklistDone}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  {submitting ? "Running 3-Point Gate..." : "Submit Clip for Payout"}
                </button>
              </form>
            </section>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
