"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ExternalLink, FileCheck2, Send, Video } from "lucide-react";
import { formatINRFromPaise, formatViews } from "@/lib/format";
import { REJECTION_REASONS } from "@/lib/guardrails";
import { PlatformPill } from "@/components/brand-mark";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface CreatorSubmissionItem {
  id: string;
  platform: string;
  postUrl: string;
  latestViews: number;
  latestLikes: number;
  botScore: number;
  earnedPaise: number;
  settledPaise: number;
  status: string;
  rejectionCode: string | null;
  rejectionNote: string | null;
  proofRequestedAt: string | null;
  proofVideoUrl: string | null;
  appealUsed: boolean;
  appealText: string | null;
  campaign: {
    id: string;
    title: string;
    cpmPaise: number;
    capPaise: number;
    org: { name: string };
  };
  socialAccount: { handle: string };
}

export default function SubmissionsPage() {
  const queryClient = useQueryClient();
  const { openAuthModal, pushToast } = useAppUI();

  const { data: me } = useQuery<{ user: { id: string } | null }>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const { data, isLoading } = useQuery<{ submissions: CreatorSubmissionItem[] }>({
    queryKey: ["submissions"],
    enabled: Boolean(me?.user),
    queryFn: async () => {
      const res = await fetch("/api/submissions?scope=creator");
      if (!res.ok) return { submissions: [] };
      return res.json();
    },
  });

  const [appealTarget, setAppealTarget] = useState<string | null>(null);
  const [appealText, setAppealText] = useState("");
  const [proofVideoUrl, setProofVideoUrl] = useState("");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingAppeal, setSubmittingAppeal] = useState(false);

  async function handleProofFileSelect(file: File | undefined) {
    if (!file) return;
    setUploadingProof(true);
    try {
      const presignRes = await fetch("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "proof_video",
          filename: file.name,
          contentType: file.type || "video/mp4",
          sizeBytes: file.size,
        }),
      });
      const presign = await presignRes.json();
      if (!presignRes.ok) {
        pushToast(presign.error || "Could not prepare upload", "error");
        return;
      }
      if (presign.mode === "s3" && presign.uploadUrl) {
        const putRes = await fetch(presign.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "video/mp4" },
          body: file,
        });
        if (!putRes.ok) {
          pushToast("S3/R2 video upload failed", "error");
          return;
        }
      }
      setProofVideoUrl(presign.publicUrl);
      pushToast("Analytics proof recording attached!", "success");
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleAppeal(subId: string) {
    setSubmittingAppeal(true);
    try {
      const res = await fetch(`/api/submissions/${subId}/appeal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appealText, proofVideoUrl }),
      });
      const resData = await res.json();
      if (!res.ok) {
        pushToast(resData.error || "Appeal submission failed", "error");
      } else {
        pushToast("Appeal submitted for brand & Trust & Safety review!", "success");
        setAppealTarget(null);
        setAppealText("");
        setProofVideoUrl("");
        await queryClient.invalidateQueries({ queryKey: ["submissions"] });
      }
    } finally {
      setSubmittingAppeal(false);
    }
  }

  const submissions = data?.submissions ?? [];

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-[#059669]" aria-hidden="true" />
              <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
                My Clip Submissions &amp; Appeals
              </h1>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Track verified views, rolling INR settlements, 48h proof requests, and submit 1 appeal per rejected clip.
            </p>
          </div>
          <Link
            href="/discover"
            className="rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-bold text-white"
          >
            Find Campaigns →
          </Link>
        </header>

        {!me?.user && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 text-sm text-blue-950">
            Sign in to view your clip submissions and earnings.{" "}
            <button
              type="button"
              onClick={() => openAuthModal("/submissions")}
              className="ml-2 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold text-white"
            >
              Sign in now
            </button>
          </div>
        )}

        {isLoading && (
          <div className="h-44 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        )}

        <div className="space-y-4">
          {submissions.map((sub) => {
            const needsProof =
              Boolean(sub.proofRequestedAt) ||
              sub.status === "FLAGGED_FRAUD" ||
              sub.rejectionCode === "NON_GENUINE_VIEWS";
            const canAppeal =
              !sub.appealUsed &&
              (sub.status === "REJECTED" || sub.status === "FLAGGED_FRAUD");

            return (
              <article
                key={sub.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <PlatformPill platform={sub.platform} />
                      <span className="font-mono-num text-xs font-bold text-[#0F172A]">
                        @{sub.socialAccount.handle}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          sub.status === "APPROVED"
                            ? "bg-[#ECFDF5] text-[#059669]"
                            : sub.status === "REJECTED"
                              ? "bg-rose-100 text-rose-800"
                              : sub.status === "FLAGGED_FRAUD"
                                ? "bg-amber-100 text-amber-900"
                                : "bg-slate-100 text-[#475569]"
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>
                    <Link
                      href={`/campaigns/${sub.campaign.id}`}
                      className="font-heading mt-2 block text-base font-extrabold text-[#0F172A] hover:text-[#2563EB]"
                    >
                      {sub.campaign.title}
                    </Link>
                  </div>

                  <div className="text-right">
                    <p className="font-mono-num text-lg font-extrabold text-[#059669]">
                      {formatINRFromPaise(sub.earnedPaise)}
                    </p>
                    <p className="font-mono-num text-xs text-[#475569]">
                      {formatViews(sub.latestViews)} views · Cap{" "}
                      {formatINRFromPaise(sub.campaign.capPaise, { compact: true })}
                    </p>
                  </div>
                </div>

                {sub.status === "REJECTED" && sub.rejectionCode && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-bold">
                        {REJECTION_REASONS[sub.rejectionCode]?.label ?? sub.rejectionCode}
                      </p>
                      <p className="mt-0.5">{sub.rejectionNote}</p>
                    </div>
                  </div>
                )}

                {needsProof && !sub.proofVideoUrl && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <Video className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-bold">Mandatory 48h Native Analytics Screen Recording</p>
                      <p className="mt-0.5">
                        Open Instagram Insights or YouTube Studio from your live post, refresh, and scroll through Views, Watch Time, Traffic Source, and Top Countries.
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <a
                    href={sub.postUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:underline"
                  >
                    View Post <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>

                  {canAppeal && (
                    <button
                      type="button"
                      onClick={() => setAppealTarget(appealTarget === sub.id ? null : sub.id)}
                      className="rounded-full border border-[#E2E8F0] px-3.5 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50"
                    >
                      Submit Appeal / Proof (1 allowed)
                    </button>
                  )}
                  {sub.appealUsed && (
                    <span className="text-xs font-semibold text-[#475569]">
                      Appeal submitted
                    </span>
                  )}
                </div>

                {appealTarget === sub.id && (
                  <div className="mt-4 space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <textarea
                      rows={2}
                      value={appealText}
                      onChange={(e) => setAppealText(e.target.value)}
                      placeholder="Explain why your clip satisfies the brief rules..."
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50">
                        <Video className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                        <span>{uploadingProof ? "Uploading..." : "Upload MP4/MOV Screen Recording"}</span>
                        <input
                          type="file"
                          accept="video/mp4,video/quicktime,video/webm"
                          className="sr-only"
                          onChange={(e) => handleProofFileSelect(e.target.files?.[0])}
                        />
                      </label>
                      {proofVideoUrl && (
                        <span className="truncate text-[11px] font-semibold text-[#059669]">
                          Attached ✓
                        </span>
                      )}
                    </div>
                    <input
                      type="url"
                      value={proofVideoUrl}
                      onChange={(e) => setProofVideoUrl(e.target.value)}
                      placeholder="Or paste MP4/Drive analytics recording URL"
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={submittingAppeal}
                        onClick={() => handleAppeal(sub.id)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold text-white"
                      >
                        <Send className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                        {submittingAppeal ? "Sending..." : "Submit Appeal"}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </WorkspaceShell>
  );
}
