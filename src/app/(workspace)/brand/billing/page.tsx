"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, Receipt } from "lucide-react";
import { formatINRFromPaise } from "@/lib/format";
import { WorkspaceShell } from "@/components/workspace-shell";

interface BillingResponse {
  organization: {
    name: string;
    gstin: string | null;
    billingName: string | null;
    billingEmail: string | null;
    isVerified: boolean;
  } | null;
  campaigns: Array<{
    id: string;
    title: string;
    status: string;
    budgetPaise: number;
    spentPaise: number;
    escrowRemainingPaise: number;
    feePaise: number;
    gstPaise: number;
    platformFeePct: number;
  }>;
  refundWalletPaise: number;
}

export default function BrandBillingPage() {
  const { data, isLoading } = useQuery<BillingResponse>({
    queryKey: ["brand-billing"],
    queryFn: async () => {
      const res = await fetch("/api/brand/billing");
      if (!res.ok) return { organization: null, campaigns: [], refundWalletPaise: 0 };
      return res.json();
    },
  });

  const org = data?.organization;
  const campaigns = data?.campaigns ?? [];
  const totalEscrowRemaining = campaigns.reduce((acc, c) => acc + c.escrowRemainingPaise, 0);
  const totalSpent = campaigns.reduce((acc, c) => acc + c.spentPaise, 0);

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
            <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
              Escrow &amp; GST Billing Ledger
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Live campaign escrow balances, platform fees ({org?.isVerified ? "8% Verified" : "10% Standard"}), and 18% B2B GST breakdown.
          </p>
        </header>

        {isLoading && (
          <div className="h-44 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        )}

        {org && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-xs font-bold text-[#475569]">Active Escrow Held</p>
                <p className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#059669]">
                  {formatINRFromPaise(totalEscrowRemaining)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-xs font-bold text-[#475569]">Total Creator Spend</p>
                <p className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#0F172A]">
                  {formatINRFromPaise(totalSpent)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-xs font-bold text-[#475569]">B2B GSTIN Profile</p>
                <p className="font-mono-num mt-1.5 text-sm font-bold text-[#0F172A]">
                  {org.gstin || "Not provided (Consumer GST)"}
                </p>
                <p className="mt-0.5 text-[11px] text-[#475569]">{org.billingEmail}</p>
              </div>
            </div>

            <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-5 py-4">
                <FileText className="h-4 w-4 text-[#475569]" aria-hidden="true" />
                <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                  Campaign Escrow &amp; Tax Summary
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#F8FAFC] font-bold uppercase tracking-wider text-[#475569]">
                    <tr>
                      <th scope="col" className="px-5 py-3">Campaign</th>
                      <th scope="col" className="px-5 py-3">Budget</th>
                      <th scope="col" className="px-5 py-3">Fee + GST (18%)</th>
                      <th scope="col" className="px-5 py-3">Escrow Left</th>
                      <th scope="col" className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {campaigns.map((c) => (
                      <tr key={c.id}>
                        <td className="px-5 py-3 font-bold text-[#0F172A]">{c.title}</td>
                        <td className="font-mono-num px-5 py-3">
                          {formatINRFromPaise(c.budgetPaise)}
                        </td>
                        <td className="font-mono-num px-5 py-3 text-[#475569]">
                          {formatINRFromPaise(c.feePaise + c.gstPaise)} ({c.platformFeePct}%)
                        </td>
                        <td className="font-mono-num px-5 py-3 font-bold text-[#059669]">
                          {formatINRFromPaise(c.escrowRemainingPaise)}
                        </td>
                        <td className="px-5 py-3 font-bold">{c.status}</td>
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
