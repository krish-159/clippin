"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  ShieldAlert,
  Video,
  XCircle,
} from "lucide-react";
import { FRAUD_SIGNAL_CATALOG } from "@/lib/anti-fraud";
import { formatINRFromPaise, formatViews } from "@/lib/format";
import { REJECTION_REASONS } from "@/lib/guardrails";
import { PlatformPill } from "@/components/brand-mark";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface ReviewSubmission {
  id: string;
  platform: string;
  postUrl: string;
  latestViews: number;
  latestLikes: number;
  latestComments: number;
  botScore: number;
  fraudSignalsJson: string[] | null;
  proofVideoUrl: string | null;
  earnedPaise: number;
  status: string;
  appealText: string | null;
  campaign: {
    id: string;
    title: string;
    cpmPaise: number;
    capPaise: number;
    botThreshold: number;
  };
  user: { id: string; name: string; stateName: string | null };
  socialAccount: { handle: string; analyticsEnabled: boolean };
  snapshots: Array<{ istDate: string; views: number; likes: number }>;
}

export default function BrandReviewQueuePage() {
  const queryClient = useQueryClient();
  const { pushToast } = useAppUI();

  const { data, isLoading } = useQuery<{ submissions: ReviewSubmission[] }>({
    queryKey: ["brand-review-queue"],
    queryFn: async () => {
      const res = await fetch("/api/submissions?scope=brand_review");
      if (!res.ok) return { submissions: [] };
      return res.json();
    },
  });

  const submissions = data?.submissions ?? [];
  const [activeId, setActiveId] = useState<string | null>(null);
  const [rejectCode, setRejectCode] = useState("OFF_BRIEF");
  const [rejectNote, setRejectNote] = useState("");
  const [rejectModalOpen, setRejectModalOpen] = useState(false);

  const selected =
    submissions.find((s) => s.id === activeId) ?? submissions[0] ?? null;

  async function runAction(
    subId: string,
    action: "APPROVE" | "REQUEST_PROOF" | "FLAG" | "REJECT"
  ) {
    const res = await fetch(`/api/submissions/${subId}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        ...(action === "REJECT"
          ? { rejectionCode: rejectCode, rejectionNote: rejectNote }
          : {}),
      }),
    });
    const resData = await res.json();
    if (!res.ok) {
      pushToast(resData.error || "Action failed", "error");
    } else {
      pushToast(`Submission updated: ${action}`, "success");
      setRejectModalOpen(false);
      setRejectNote("");
      await queryClient.invalidateQueries({ queryKey: ["brand-review-queue"] });
    }
  }

  // Keyboard shortcuts: A Approve, P Request 48h Proof, F Silent Flag, R Open Reject
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !selected ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          (document.activeElement?.tagName || "").toUpperCase()
        )
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "a") {
        e.preventDefault();
        runAction(selected.id, "APPROVE");
      } else if (k === "p") {
        e.preventDefault();
        runAction(selected.id, "REQUEST_PROOF");
      } else if (k === "f") {
        e.preventDefault();
        runAction(selected.id, "FLAG");
      } else if (k === "r") {
        e.preventDefault();
        setRejectModalOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  const engagementRate = selected
    ? (((selected.latestLikes + selected.latestComments) / Math.max(1, selected.latestViews)) * 100).toFixed(2)
    : "0.00";

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[#EA580C]" aria-hidden="true" />
              <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
                Bot-Score &amp; View-Curve Review Queue
              </h1>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Sorted by highest 0–100 Bot Score first. Keyboard shortcuts:{" "}
              <kbd className="rounded border px-1.5 py-0.5 font-mono-num">A</kbd> Approve ·{" "}
              <kbd className="rounded border px-1.5 py-0.5 font-mono-num">P</kbd> Request 48h Proof ·{" "}
              <kbd className="rounded border px-1.5 py-0.5 font-mono-num">F</kbd> Flag ·{" "}
              <kbd className="rounded border px-1.5 py-0.5 font-mono-num">R</kbd> Reject
            </p>
          </div>
        </header>

        {isLoading && (
          <div className="h-64 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        )}

        {!isLoading && submissions.length === 0 && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
            No clips in review queue. Sign in as Demo Brand (Seekho) to inspect seeded flagged &amp; pending clips.
          </div>
        )}

        {submissions.length > 0 && selected && (
          <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
            {/* Queue List */}
            <div className="space-y-2.5">
              {submissions.map((sub) => {
                const isSel = sub.id === selected.id;
                const highRisk = sub.botScore >= sub.campaign.botThreshold;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setActiveId(sub.id)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      isSel
                        ? "border-[#0A0A0A] bg-white shadow-sm ring-1 ring-[#0A0A0A]"
                        : "border-[#E2E8F0] bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#0F172A]">
                        @{sub.socialAccount.handle}
                      </span>
                      <span
                        className={`font-mono-num rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                          highRisk
                            ? "bg-rose-100 text-rose-800"
                            : sub.botScore >= 40
                              ? "bg-amber-100 text-amber-800"
                              : "bg-[#ECFDF5] text-[#059669]"
                        }`}
                      >
                        Bot {sub.botScore}/100
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-[#475569]">
                      {sub.campaign.title}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="font-mono-num font-semibold text-[#0F172A]">
                        {formatViews(sub.latestViews, true)} views
                      </span>
                      <span className="font-bold text-[#475569]">{sub.status}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Moderation Panel */}
            <div className="space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <PlatformPill platform={selected.platform} />
                    <h2 className="font-heading text-lg font-extrabold text-[#0F172A]">
                      {selected.user.name} (@{selected.socialAccount.handle})
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-[#475569]">
                      {selected.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#475569]">{selected.campaign.title}</p>
                </div>

                <a
                  href={selected.postUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] px-3.5 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50"
                >
                  Open Live Clip
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] text-[#475569]">Verified Views</p>
                  <p className="font-mono-num mt-0.5 text-lg font-extrabold text-[#0F172A]">
                    {formatViews(selected.latestViews)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] text-[#475569]">Engagement Rate</p>
                  <p className="font-mono-num mt-0.5 text-lg font-extrabold text-[#0F172A]">
                    {engagementRate}%
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] text-[#475569]">Est. Payout</p>
                  <p className="font-mono-num mt-0.5 text-lg font-extrabold text-[#059669]">
                    {formatINRFromPaise(selected.earnedPaise)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[11px] text-[#475569]">Bot Risk Score</p>
                  <p
                    className={`font-mono-num mt-0.5 text-lg font-extrabold ${
                      selected.botScore >= selected.campaign.botThreshold
                        ? "text-rose-600"
                        : "text-[#059669]"
                    }`}
                  >
                    {selected.botScore} / 100
                  </p>
                </div>
              </div>

              {/* Recharts View-Velocity Curve */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#475569]">
                  7-Day IST View-Velocity Curve
                </p>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={selected.snapshots}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="istDate" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="views"
                        stroke={selected.botScore >= 70 ? "#E11D48" : "#059669"}
                        fill={selected.botScore >= 70 ? "#FFE4E6" : "#D1FAE5"}
                        strokeWidth={2.5}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Fraud Signal Chips */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#475569]">
                  Triggered Anti-Fraud Signals
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(selected.fraudSignalsJson ?? []).length === 0 ? (
                    <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#059669]">
                      Clean organic growth curve · 0 fraud signals
                    </span>
                  ) : (
                    (selected.fraudSignalsJson ?? []).map((code) => {
                      const meta = FRAUD_SIGNAL_CATALOG[code];
                      return (
                        <span
                          key={code}
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            meta?.severity === "high"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {code} (+{meta?.weight ?? 20}) · {meta?.label ?? code}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              {selected.proofVideoUrl && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs">
                  <p className="font-bold text-[#0F172A]">Creator Proof Recording Uploaded:</p>
                  <a
                    href={selected.proofVideoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 font-bold text-[#2563EB] underline"
                  >
                    Inspect Analytics Screen Recording →
                  </a>
                </div>
              )}

              {/* Moderator Action Controls */}
              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => runAction(selected.id, "APPROVE")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Approve (A)
                </button>
                <button
                  type="button"
                  onClick={() => runAction(selected.id, "REQUEST_PROOF")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:bg-slate-50"
                >
                  <Video className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  Request 48h Proof (P)
                </button>
                <button
                  type="button"
                  onClick={() => runAction(selected.id, "FLAG")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  Silent Flag (F)
                </button>
                <button
                  type="button"
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Reject (R)
                </button>
              </div>

              {rejectModalOpen && (
                <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                  <p className="text-xs font-bold text-rose-900">
                    Select 1 of 7 Standardized Rejection Codes
                  </p>
                  <select
                    aria-label="Rejection code"
                    value={rejectCode}
                    onChange={(e) => setRejectCode(e.target.value)}
                    className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {Object.values(REJECTION_REASONS).map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.code} — {r.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder="1-sentence reason citing the violated brief rule..."
                    className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRejectModalOpen(false)}
                      className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => runAction(selected.id, "REJECT")}
                      className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-bold text-white"
                    >
                      Confirm Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
