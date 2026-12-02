"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Ban, Check, ShieldAlert, X } from "lucide-react";
import { formatINRFromPaise, formatViews } from "@/lib/format";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface AdminPayload {
  pendingOrgs: Array<{
    id: string;
    name: string;
    category: string;
    gstin: string | null;
    websiteUrl: string | null;
    owner: { name: string; email: string | null };
  }>;
  flaggedSubmissions: Array<{
    id: string;
    postUrl: string;
    latestViews: number;
    botScore: number;
    earnedPaise: number;
    proofVideoUrl: string | null;
    campaign: { title: string };
    user: { name: string };
    socialAccount: { handle: string; platform: string };
  }>;
  users: Array<{
    id: string;
    name: string;
    email: string | null;
    stateName: string | null;
    isBanned: boolean;
    roles: string[];
    approvedViewsTotal: number;
  }>;
}

export default function AdminPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useAppUI();

  const { data, isLoading, isError } = useQuery<AdminPayload>({
    queryKey: ["admin-console"],
    queryFn: async () => {
      const res = await fetch("/api/admin");
      if (!res.ok) throw new Error("Admin access required");
      return res.json();
    },
  });

  async function act(
    action: "VERIFY_ORG" | "REJECT_ORG_VERIFY" | "DISMISS_FLAG" | "CONFIRM_FRAUD" | "TOGGLE_BAN",
    targetId: string
  ) {
    const res = await fetch("/api/admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, targetId }),
    });
    const resData = await res.json();
    if (!res.ok) {
      pushToast(resData.error || "Admin action failed", "error");
    } else {
      pushToast(`Executed ${action}`, "success");
      await queryClient.invalidateQueries({ queryKey: ["admin-console"] });
    }
  }

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-rose-600" aria-hidden="true" />
            <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
              Platform Trust &amp; Safety / Admin Console
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Approve Verified Brand badges (8% fee tier), adjudicate flagged bot disputes, and enforce account bans.
          </p>
        </header>

        {isError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-semibold text-rose-900">
            Admin role required. Sign in as Demo Brand / Admin (Siddharth Rao) to access this console.
          </div>
        )}

        {isLoading && (
          <div className="h-44 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        )}

        {data && (
          <>
            {/* Pending Verified Brand Requests */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 text-amber-500" aria-hidden="true" />
                <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                  Pending Brand Verification Requests ({data.pendingOrgs.length})
                </h2>
              </div>
              <div className="mt-3 space-y-2.5">
                {data.pendingOrgs.length === 0 && (
                  <p className="text-xs text-[#475569]">No pending verification requests.</p>
                )}
                {data.pendingOrgs.map((org) => (
                  <div
                    key={org.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">{org.name}</p>
                      <p className="text-xs text-[#475569]">
                        {org.category} · GSTIN: {org.gstin || "None"} · Owner: {org.owner.name}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => act("VERIFY_ORG", org.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#059669] px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve (8% fee)
                      </button>
                      <button
                        type="button"
                        onClick={() => act("REJECT_ORG_VERIFY", org.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-bold text-[#475569]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Flagged Fraud Adjudication */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                Flagged Fraud &amp; Proof Disputes ({data.flaggedSubmissions.length})
              </h2>
              <div className="mt-3 space-y-2.5">
                {data.flaggedSubmissions.length === 0 && (
                  <p className="text-xs text-[#475569]">No active fraud flags.</p>
                )}
                {data.flaggedSubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">
                        @{sub.socialAccount.handle} ({sub.user.name}) · Bot Score {sub.botScore}/100
                      </p>
                      <p className="font-mono-num text-xs text-[#475569]">
                        {sub.campaign.title} · {formatViews(sub.latestViews)} views ·{" "}
                        {formatINRFromPaise(sub.earnedPaise)}
                      </p>
                      {sub.proofVideoUrl && (
                        <a
                          href={sub.proofVideoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs font-bold text-[#2563EB] underline"
                        >
                          Watch Proof Recording →
                        </a>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => act("DISMISS_FLAG", sub.id)}
                        className="rounded-full bg-[#059669] px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        Dismiss Flag &amp; Resume
                      </button>
                      <button
                        type="button"
                        onClick={() => act("CONFIRM_FRAUD", sub.id)}
                        className="rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        Confirm Fraud &amp; Forfeit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* User Moderation */}
            <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
              <div className="border-b border-[#E2E8F0] px-5 py-4">
                <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                  Accounts &amp; Ban Enforcement
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#F8FAFC] font-bold uppercase text-[#475569]">
                    <tr>
                      <th scope="col" className="px-5 py-3">User</th>
                      <th scope="col" className="px-5 py-3">State</th>
                      <th scope="col" className="px-5 py-3">Views</th>
                      <th scope="col" className="px-5 py-3">Status</th>
                      <th scope="col" className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.users.slice(0, 12).map((u) => (
                      <tr key={u.id}>
                        <td className="px-5 py-3 font-bold text-[#0F172A]">{u.name}</td>
                        <td className="px-5 py-3 text-[#475569]">{u.stateName || "India"}</td>
                        <td className="font-mono-num px-5 py-3">
                          {formatViews(u.approvedViewsTotal)}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              u.isBanned
                                ? "bg-rose-100 text-rose-800"
                                : "bg-[#ECFDF5] text-[#059669]"
                            }`}
                          >
                            {u.isBanned ? "BANNED" : "ACTIVE"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => act("TOGGLE_BAN", u.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] px-3 py-1 font-bold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Ban className="h-3 w-3" aria-hidden="true" />
                            {u.isBanned ? "Unban" : "Ban"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
