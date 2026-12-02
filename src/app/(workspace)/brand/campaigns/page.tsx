"use client";

import React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Pause, Play, PlusCircle, StopCircle } from "lucide-react";
import { formatINRFromPaise } from "@/lib/format";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface BrandCampaignRow {
  id: string;
  title: string;
  status: "DRAFT" | "LIVE" | "PAUSED" | "COMPLETED" | "CANCELLED";
  accessMode: string;
  inviteToken: string | null;
  cpmPaise: number;
  budgetPaise: number;
  spentPaise: number;
  _count: { submissions: number; memberships: number };
}

export default function BrandCampaignsPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useAppUI();

  const { data, isLoading } = useQuery<{ campaigns: BrandCampaignRow[] }>({
    queryKey: ["my-brand-campaigns"],
    queryFn: async () => {
      const res = await fetch("/api/campaigns?mine=true");
      if (!res.ok) return { campaigns: [] };
      return res.json();
    },
  });

  async function updateStatus(id: string, status: "LIVE" | "PAUSED" | "COMPLETED") {
    const res = await fetch(`/api/campaigns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const resData = await res.json();
    if (!res.ok) {
      pushToast(resData.error || "Could not update campaign status", "error");
    } else {
      pushToast(
        status === "COMPLETED"
          ? "Campaign completed & unspent escrow refunded!"
          : `Campaign status updated to ${status}.`,
        "success"
      );
      await queryClient.invalidateQueries({ queryKey: ["my-brand-campaigns"] });
    }
  }

  function copyInvite(c: BrandCampaignRow) {
    if (!c.inviteToken) return;
    const url = `${window.location.origin}/campaigns/${c.id}?invite=${c.inviteToken}`;
    navigator.clipboard.writeText(url);
    pushToast("Private invite link copied!", "success");
  }

  const campaigns = data?.campaigns ?? [];

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
              Manage Brand Campaigns
            </h1>
            <p className="mt-1 text-xs text-[#475569]">
              Monitor spend, copy private invite links, pause intake, or close a campaign to refund unspent escrow.
            </p>
          </div>
          <Link
            href="/brand/campaigns/new"
            className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-4 py-2.5 text-xs font-bold text-white"
          >
            <PlusCircle className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            Launch Campaign
          </Link>
        </header>

        {isLoading && (
          <div className="h-44 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        )}

        {!isLoading && campaigns.length === 0 && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
            No campaigns created yet.{" "}
            <Link href="/brand/campaigns/new" className="font-bold text-[#2563EB] underline">
              Launch your first campaign →
            </Link>
          </div>
        )}

        <div className="space-y-3">
          {campaigns.map((c) => {
            const pct = Math.min(
              100,
              Math.round((c.spentPaise / Math.max(1, c.budgetPaise)) * 100)
            );
            return (
              <article
                key={c.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          c.status === "LIVE"
                            ? "bg-[#ECFDF5] text-[#059669]"
                            : c.status === "PAUSED"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {c.status}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-[#475569]">
                        {c.accessMode}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-[#059669]">
                        {formatINRFromPaise(c.cpmPaise)}/1K
                      </span>
                    </div>

                    <Link
                      href={`/campaigns/${c.id}`}
                      className="font-heading mt-2 block text-base font-extrabold text-[#0F172A] hover:text-[#2563EB]"
                    >
                      {c.title}
                    </Link>

                    <p className="font-mono-num mt-1 text-xs text-[#475569]">
                      {formatINRFromPaise(c.spentPaise)} spent of{" "}
                      {formatINRFromPaise(c.budgetPaise)} ({pct}%) · {c._count.submissions} clips ·{" "}
                      {c._count.memberships} creators
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {c.accessMode === "PRIVATE" && c.inviteToken && (
                      <button
                        type="button"
                        onClick={() => copyInvite(c)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy Invite Link
                      </button>
                    )}

                    {c.status === "LIVE" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(c.id, "PAUSED")}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900"
                      >
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause
                      </button>
                    )}

                    {c.status === "PAUSED" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(c.id, "LIVE")}
                        className="inline-flex items-center gap-1 rounded-full bg-[#059669] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Resume
                      </button>
                    )}

                    {(c.status === "LIVE" || c.status === "PAUSED") && (
                      <button
                        type="button"
                        onClick={() => updateStatus(c.id, "COMPLETED")}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800"
                      >
                        <StopCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        End &amp; Refund
                      </button>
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
