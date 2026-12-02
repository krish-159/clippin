"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, PlusCircle, ShieldCheck } from "lucide-react";
import { formatINRFromPaise } from "@/lib/format";
import { CAMPAIGN_CATEGORIES, GSTIN_REGEX } from "@/lib/guardrails";
import { VerifiedBadge } from "@/components/brand-mark";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface OrgData {
  id: string;
  name: string;
  category: string;
  logoUrl: string | null;
  websiteUrl: string | null;
  socialUrl: string | null;
  gstin: string | null;
  billingName: string | null;
  billingEmail: string | null;
  verificationRequested: boolean;
  isVerified: boolean;
}

export default function BrandOnboardingPage() {
  const queryClient = useQueryClient();
  const { openAuthModal, pushToast } = useAppUI();

  const { data: me } = useQuery<{
    user: { id: string; name: string; email: string | null; organizations: OrgData[] } | null;
  }>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const { data: myCampaignsData } = useQuery<{
    campaigns: Array<{
      id: string;
      title: string;
      status: string;
      budgetPaise: number;
      spentPaise: number;
      cpmPaise: number;
      _count: { submissions: number; memberships: number };
    }>;
  }>({
    queryKey: ["my-brand-campaigns"],
    enabled: Boolean(me?.user && me.user.organizations.length > 0),
    queryFn: async () => {
      const res = await fetch("/api/campaigns?mine=true");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const existingOrg = me?.user?.organizations?.[0];

  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(CAMPAIGN_CATEGORIES[0]);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [socialUrl, setSocialUrl] = useState("");
  const [gstin, setGstin] = useState("");
  const [billingName, setBillingName] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [verificationRequested, setVerificationRequested] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existingOrg) {
      setName(existingOrg.name);
      setCategory(existingOrg.category);
      setWebsiteUrl(existingOrg.websiteUrl || "");
      setSocialUrl(existingOrg.socialUrl || "");
      setGstin(existingOrg.gstin || "");
      setBillingName(existingOrg.billingName || me?.user?.name || "");
      setBillingEmail(existingOrg.billingEmail || me?.user?.email || "");
      setVerificationRequested(existingOrg.verificationRequested);
    } else if (me?.user) {
      setBillingName(me.user.name);
      setBillingEmail(me.user.email || "");
    }
  }, [existingOrg, me?.user]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!me?.user) {
      openAuthModal("/brand/onboarding");
      return;
    }
    if (gstin.trim() && !GSTIN_REGEX.test(gstin.trim().toUpperCase())) {
      pushToast("Invalid 15-digit GSTIN format (e.g. 27AABCS1429B1Z5).", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/brand/org", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          websiteUrl,
          socialUrl,
          gstin: gstin.trim().toUpperCase(),
          billingName,
          billingEmail,
          verificationRequested,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || "Could not save organization", "error");
      } else {
        pushToast("Brand profile saved!", "success");
        await queryClient.invalidateQueries({ queryKey: ["me"] });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
              <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
                Brand Dashboard &amp; Registration
              </h1>
              {existingOrg?.isVerified && <VerifiedBadge />}
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Register your Indian business, add optional GSTIN for B2B tax invoices, and launch view-based campaigns.
            </p>
          </div>
          {existingOrg && (
            <Link
              href="/brand/campaigns/new"
              className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              <PlusCircle className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Launch Campaign
            </Link>
          )}
        </header>

        {/* Active Campaigns Summary */}
        {myCampaignsData && myCampaignsData.campaigns.length > 0 && (
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
              Your Brand Campaigns
            </h2>
            <div className="mt-3 space-y-2.5">
              {myCampaignsData.campaigns.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#0F172A]">{c.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          c.status === "LIVE"
                            ? "bg-[#ECFDF5] text-[#059669]"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p className="font-mono-num mt-0.5 text-xs text-[#475569]">
                      {formatINRFromPaise(c.spentPaise)} / {formatINRFromPaise(c.budgetPaise)} ·{" "}
                      {c._count.submissions} clips · {c._count.memberships} creators
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href="/brand/review"
                      className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A]"
                    >
                      Review Queue
                    </Link>
                    <Link
                      href={`/campaigns/${c.id}`}
                      className="rounded-full bg-[#0A0A0A] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      View
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Company Registration Form */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
          <h2 className="font-heading text-lg font-extrabold text-[#0F172A]">
            {existingOrg ? "Update Brand Profile" : "Register Your Brand"}
          </h2>

          <form onSubmit={handleSave} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="brand-name" className="block text-xs font-bold text-[#0F172A]">
                Business / Brand Name *
              </label>
              <input
                id="brand-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Seekho Learning Pvt Ltd"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="brand-cat" className="block text-xs font-bold text-[#0F172A]">
                Industry Category *
              </label>
              <select
                id="brand-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium"
              >
                {CAMPAIGN_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="brand-web" className="block text-xs font-bold text-[#0F172A]">
                Website URL
              </label>
              <input
                id="brand-web"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourbrand.in"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="brand-social" className="block text-xs font-bold text-[#0F172A]">
                Official Instagram / YouTube URL
              </label>
              <input
                id="brand-social"
                type="url"
                value={socialUrl}
                onChange={(e) => setSocialUrl(e.target.value)}
                placeholder="https://instagram.com/yourbrand"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="brand-gstin" className="block text-xs font-bold text-[#0F172A]">
                15-Digit GSTIN (Optional · for GST Tax Invoice)
              </label>
              <input
                id="brand-gstin"
                type="text"
                maxLength={15}
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="27AABCS1429B1Z5"
                className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm uppercase"
              />
            </div>

            <div>
              <label htmlFor="brand-bname" className="block text-xs font-bold text-[#0F172A]">
                Billing Contact Name *
              </label>
              <input
                id="brand-bname"
                type="text"
                required
                value={billingName}
                onChange={(e) => setBillingName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="brand-bemail" className="block text-xs font-bold text-[#0F172A]">
                Work / Billing Email *
              </label>
              <input
                id="brand-bemail"
                type="email"
                required
                value={billingEmail}
                onChange={(e) => setBillingEmail(e.target.value)}
                placeholder="finance@yourbrand.in"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <label className="flex items-start gap-3 text-xs text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={verificationRequested}
                  onChange={(e) => setVerificationRequested(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#0A0A0A]"
                />
                <span>
                  <strong className="flex items-center gap-1">
                    <ShieldCheck className="h-4 w-4 text-amber-500" aria-hidden="true" />
                    Request Verified Brand Badge
                  </strong>
                  <span className="mt-0.5 block text-[#475569]">
                    Reduces your platform fee from 10% to 8% upon admin review.
                  </span>
                </span>
              </label>
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-6 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                {saving ? "Saving..." : existingOrg ? "Save Changes" : "Create Brand Profile"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </WorkspaceShell>
  );
}
