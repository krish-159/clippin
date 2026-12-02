"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, UserCheck, X } from "lucide-react";
import { formatViews, getCreatorLevel } from "@/lib/format";
import { PlatformPill } from "@/components/brand-mark";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface ApplicationItem {
  id: string;
  pitchText: string | null;
  answersJson: string[] | null;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  createdAt: string;
  campaign: { id: string; title: string };
  user: { id: string; name: string; stateName: string | null; approvedViewsTotal: number };
  socialAccount: {
    platform: string;
    handle: string;
    followerCount: number;
    analyticsEnabled: boolean;
  };
}

export default function BrandApplicationsPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useAppUI();

  const { data, isLoading } = useQuery<{ applications: ApplicationItem[] }>({
    queryKey: ["brand-applications"],
    queryFn: async () => {
      const res = await fetch("/api/brand/applications");
      if (!res.ok) return { applications: [] };
      return res.json();
    },
  });

  async function decide(id: string, status: "ACCEPTED" | "REJECTED") {
    const res = await fetch(`/api/memberships/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      pushToast("Failed to update application", "error");
    } else {
      pushToast(
        status === "ACCEPTED" ? "Creator accepted & brief unlocked!" : "Application declined.",
        status === "ACCEPTED" ? "success" : "info"
      );
      await queryClient.invalidateQueries({ queryKey: ["brand-applications"] });
    }
  }

  const apps = data?.applications ?? [];

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
            <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
              Creator Applications
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Review creator pitches and verified handles for your APPLICATION campaigns.
          </p>
        </header>

        {isLoading && (
          <div className="h-40 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        )}

        {!isLoading && apps.length === 0 && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
            No applications yet. Sign in as Demo Brand (Seekho) to inspect pending creator applications.
          </div>
        )}

        <div className="space-y-3">
          {apps.map((app) => {
            const lvl = getCreatorLevel(app.user.approvedViewsTotal);
            return (
              <article
                key={app.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-heading text-base font-extrabold text-[#0F172A]">
                        {app.user.name}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: lvl.badgeColor }}
                      >
                        {lvl.name}
                      </span>
                      <PlatformPill platform={app.socialAccount.platform} />
                      <span className="font-mono-num text-xs font-semibold text-[#475569]">
                        @{app.socialAccount.handle} · {formatViews(app.socialAccount.followerCount, true)} followers
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#2563EB]">
                      Campaign: {app.campaign.title}
                    </p>
                    {app.pitchText && (
                      <p className="mt-2 rounded-xl bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A]">
                        “{app.pitchText}”
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {app.status === "PENDING" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => decide(app.id, "ACCEPTED")}
                          className="inline-flex items-center gap-1 rounded-full bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => decide(app.id, "REJECTED")}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Decline
                        </button>
                      </>
                    ) : (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          app.status === "ACCEPTED"
                            ? "bg-[#ECFDF5] text-[#059669]"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {app.status}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </WorkspaceShell>
  );
}
