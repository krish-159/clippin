"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, CheckCircle2, Clock, IndianRupee, ShieldCheck, Wallet } from "lucide-react";
import { formatINRFromPaise, formatRelativeTime, getCreatorLevel } from "@/lib/format";
import { calculateWithdrawalBreakdown } from "@/lib/guardrails";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface WalletSummaryResponse {
  wallet: {
    queuedPaise: number;
    arrivingPaise: number;
    availablePaise: number;
    receivedPaise: number;
    payouts: Array<{
      id: string;
      upiId: string;
      grossPaise: number;
      feePaise: number;
      netPaise: number;
      status: string;
      createdAt: string;
    }>;
  };
  upiId: string | null;
  approvedViewsTotal: number;
}

export default function WalletPage() {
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

  const { data, isLoading } = useQuery<WalletSummaryResponse>({
    queryKey: ["wallet-summary"],
    enabled: Boolean(me?.user),
    queryFn: async () => {
      const res = await fetch("/api/wallet/summary");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const [amountRupees, setAmountRupees] = useState("5000");
  const [upiId, setUpiId] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

  useEffect(() => {
    if (data?.upiId && !upiId) {
      setUpiId(data.upiId);
    }
  }, [data?.upiId, upiId]);

  const level = getCreatorLevel(data?.approvedViewsTotal ?? 0);
  const isThalaiva = level.name === "Thalaiva";
  const grossPaiseNum = Math.max(0, Math.round(Number(amountRupees || 0) * 100));
  const preview = calculateWithdrawalBreakdown(grossPaiseNum, isThalaiva);

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!me?.user) {
      openAuthModal("/wallet");
      return;
    }
    setWithdrawing(true);
    try {
      const res = await fetch("/api/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountRupees: Number(amountRupees),
          upiId: upiId.trim(),
        }),
      });
      const resData = await res.json();
      if (!res.ok) {
        pushToast(resData.error || "Withdrawal failed", "error");
      } else {
        pushToast(
          `UPI payout of ${formatINRFromPaise(resData.payout.netPaise)} initiated!`,
          "success"
        );
        await queryClient.invalidateQueries({ queryKey: ["wallet-summary"] });
      }
    } finally {
      setWithdrawing(false);
    }
  }

  const w = data?.wallet;

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-[#059669]" aria-hidden="true" />
            <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
              Creator Wallet &amp; UPI Payouts
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Rolling 7-day earning + 3-day hold settlement into integer-paise double-entry ledger. Single-hop direct UPI payouts from ₹10.
          </p>
        </header>

        {!me?.user && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 text-sm text-blue-950">
            Sign in to view your wallet balance and withdraw via UPI.{" "}
            <button
              type="button"
              onClick={() => openAuthModal("/wallet")}
              className="ml-2 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold text-white"
            >
              Sign in now
            </button>
          </div>
        )}

        {isLoading && (
          <div className="h-44 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        )}

        {w && (
          <>
            {/* Queued -> Arriving -> Received Timeline + Available */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#475569]">
                  <Clock className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  1. Queued (7d+3d)
                </span>
                <p className="font-mono-num mt-2 text-2xl font-extrabold text-[#0F172A]">
                  {formatINRFromPaise(w.queuedPaise)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#475569]">
                  <ArrowDownToLine className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                  2. Arriving (UPI)
                </span>
                <p className="font-mono-num mt-2 text-2xl font-extrabold text-[#2563EB]">
                  {formatINRFromPaise(w.arrivingPaise)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#475569]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                  3. Received Total
                </span>
                <p className="font-mono-num mt-2 text-2xl font-extrabold text-[#0F172A]">
                  {formatINRFromPaise(w.receivedPaise)}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-[#ECFDF5] p-4">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#059669]">
                  <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                  Available Now
                </span>
                <p className="font-mono-num mt-2 text-2xl font-extrabold text-[#059669]">
                  {formatINRFromPaise(w.availablePaise)}
                </p>
              </div>
            </div>

            {/* Withdrawal Form */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                  Withdraw Directly to UPI
                </h2>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  RazorpayX Single-Hop UPI · {isThalaiva ? "0% Thalaiva Fee" : "5% Platform Fee"}
                </span>
              </div>

              <form onSubmit={handleWithdraw} className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="w-amt" className="block text-xs font-bold text-[#0F172A]">
                    Amount (₹10 minimum)
                  </label>
                  <input
                    id="w-amt"
                    type="number"
                    min={10}
                    max={Math.floor(w.availablePaise / 100)}
                    required
                    value={amountRupees}
                    onChange={(e) => setAmountRupees(e.target.value)}
                    className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label htmlFor="w-upi" className="block text-xs font-bold text-[#0F172A]">
                    Verified UPI ID
                  </label>
                  <input
                    id="w-upi"
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@okicici"
                    className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs">
                  <div className="font-mono-num space-x-4 text-[#475569]">
                    <span>Gross: {formatINRFromPaise(preview.grossPaise)}</span>
                    <span>Fee ({preview.feePct}%): -{formatINRFromPaise(preview.feePaise)}</span>
                    <strong className="text-sm text-[#059669]">
                      Net to UPI: {formatINRFromPaise(preview.netPaise)}
                    </strong>
                  </div>

                  <button
                    type="submit"
                    disabled={withdrawing || grossPaiseNum < 1000 || grossPaiseNum > w.availablePaise}
                    className="rounded-full bg-[#0A0A0A] px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-45"
                  >
                    {withdrawing ? "Processing..." : "Withdraw to UPI"}
                  </button>
                </div>
              </form>
            </section>

            {/* Payout History */}
            <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
              <div className="border-b border-[#E2E8F0] px-5 py-4">
                <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
                  UPI Payout History
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#F8FAFC] font-bold uppercase tracking-wider text-[#475569]">
                    <tr>
                      <th scope="col" className="px-5 py-3">When</th>
                      <th scope="col" className="px-5 py-3">UPI ID</th>
                      <th scope="col" className="px-5 py-3">Gross</th>
                      <th scope="col" className="px-5 py-3">Fee</th>
                      <th scope="col" className="px-5 py-3">Net Paid</th>
                      <th scope="col" className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {w.payouts.map((p) => (
                      <tr key={p.id}>
                        <td className="px-5 py-3 text-[#475569]">{formatRelativeTime(p.createdAt)}</td>
                        <td className="font-mono-num px-5 py-3 font-semibold text-[#0F172A]">
                          {p.upiId}
                        </td>
                        <td className="font-mono-num px-5 py-3">
                          {formatINRFromPaise(p.grossPaise)}
                        </td>
                        <td className="font-mono-num px-5 py-3 text-[#475569]">
                          {formatINRFromPaise(p.feePaise)}
                        </td>
                        <td className="font-mono-num px-5 py-3 font-bold text-[#059669]">
                          {formatINRFromPaise(p.netPaise)}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              p.status === "COMPLETED"
                                ? "bg-[#ECFDF5] text-[#059669]"
                                : p.status === "REVERSED" || p.status === "FAILED"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-blue-100 text-[#2563EB]"
                            }`}
                          >
                            {p.status}
                          </span>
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
