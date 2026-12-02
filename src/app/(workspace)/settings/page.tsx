"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, KeyRound, Link2, Settings, ShieldCheck, Unlink } from "lucide-react";
import { PlatformPill } from "@/components/brand-mark";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface SocialAccountItem {
  id: string;
  platform: "INSTAGRAM" | "YOUTUBE" | "X";
  handle: string;
  followerCount: number;
  bioCode: string | null;
  analyticsEnabled: boolean;
  verifiedAt: string | null;
}

interface MeSettingsData {
  user: {
    id: string;
    name: string;
    stateName: string | null;
    cityName: string | null;
    upiId: string | null;
    socialAccounts: SocialAccountItem[];
  } | null;
}

const INDIAN_STATES = [
  "Maharashtra",
  "Delhi",
  "Karnataka",
  "Tamil Nadu",
  "Uttar Pradesh",
  "Bihar",
  "Gujarat",
  "Telangana",
  "West Bengal",
  "Rajasthan",
  "Kerala",
];

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { openAuthModal, pushToast } = useAppUI();

  const { data: me } = useQuery<MeSettingsData>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const user = me?.user;

  const [name, setName] = useState("");
  const [stateName, setStateName] = useState("Maharashtra");
  const [cityName, setCityName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Social verification state
  const [bioPlatform, setBioPlatform] = useState<"INSTAGRAM" | "YOUTUBE" | "X">("INSTAGRAM");
  const [bioHandle, setBioHandle] = useState("");
  const [oauthPlatform, setOauthPlatform] = useState<"INSTAGRAM" | "YOUTUBE">("INSTAGRAM");
  const [oauthHandle, setOauthHandle] = useState("");
  const [busySocial, setBusySocial] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setStateName(user.stateName || "Maharashtra");
      setCityName(user.cityName || "");
      setUpiId(user.upiId || "");
    }
  }, [user]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal("/settings");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/settings/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, stateName, cityName, upiId }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || "Could not update profile", "error");
      } else {
        pushToast("Profile & UPI ID saved!", "success");
        await queryClient.invalidateQueries({ queryKey: ["me"] });
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function initBioCode(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return openAuthModal("/settings");
    setBusySocial(true);
    try {
      const res = await fetch("/api/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bio_init", platform: bioPlatform, handle: bioHandle }),
      });
      const data = await res.json();
      if (!res.ok) pushToast(data.error || "Failed", "error");
      else {
        pushToast(`Paste ${data.account.bioCode} in your bio, then click Verify Handle.`, "info");
        setBioHandle("");
        await queryClient.invalidateQueries({ queryKey: ["me"] });
      }
    } finally {
      setBusySocial(false);
    }
  }

  async function verifyBioCode(accountId: string) {
    setBusySocial(true);
    try {
      const res = await fetch("/api/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bio_verify", accountId }),
      });
      const data = await res.json();
      if (!res.ok) pushToast(data.error || "Verification failed", "error");
      else {
        pushToast("Handle verified! You can remove the code from your bio now.", "success");
        await queryClient.invalidateQueries({ queryKey: ["me"] });
      }
    } finally {
      setBusySocial(false);
    }
  }

  async function connectOAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return openAuthModal("/settings");
    setBusySocial(true);
    try {
      const res = await fetch("/api/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "oauth_connect",
          platform: oauthPlatform,
          handle: oauthHandle,
        }),
      });
      const data = await res.json();
      if (!res.ok) pushToast(data.error || "OAuth connection failed", "error");
      else {
        pushToast("Read-only OAuth & Owner Analytics connected!", "success");
        setOauthHandle("");
        await queryClient.invalidateQueries({ queryKey: ["me"] });
      }
    } finally {
      setBusySocial(false);
    }
  }

  async function disconnectOAuth(accountId: string) {
    const res = await fetch(`/api/social?id=${encodeURIComponent(accountId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      pushToast("OAuth token revoked & analytics monitoring disconnected.", "info");
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    }
  }

  return (
    <WorkspaceShell>
      <div className="space-y-6">
        <header className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#0F172A]" aria-hidden="true" />
            <h1 className="font-heading text-2xl font-extrabold text-[#0F172A]">
              Creator Settings &amp; Verified Accounts
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Manage your Indian UPI ID, state, and read-only social account verifications (0 followers required).
          </p>
        </header>

        {!user && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 text-sm text-blue-950">
            Sign in to verify social handles and configure UPI payouts.{" "}
            <button
              type="button"
              onClick={() => openAuthModal("/settings")}
              className="ml-2 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold text-white"
            >
              Sign in now
            </button>
          </div>
        )}

        {/* Profile & UPI ID */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
          <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
            Profile &amp; Direct UPI Payout Destination
          </h2>
          <form onSubmit={saveProfile} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-bold text-[#0F172A]">
                Display Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-upi" className="block text-xs font-bold text-[#0F172A]">
                UPI ID (for RazorpayX Instant Payouts)
              </label>
              <input
                id="prof-upi"
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@okicici or mobile@ybl"
                className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-state" className="block text-xs font-bold text-[#0F172A]">
                State (shown on public ticker, never full address)
              </label>
              <select
                id="prof-state"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-city" className="block text-xs font-bold text-[#0F172A]">
                City
              </label>
              <input
                id="prof-city"
                type="text"
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-full bg-[#0A0A0A] px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                {savingProfile ? "Saving..." : "Save Profile & UPI"}
              </button>
            </div>
          </form>
        </section>

        {/* Connected Accounts List */}
        {user && (
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <h2 className="font-heading text-base font-extrabold text-[#0F172A]">
              Your Linked Social Accounts
            </h2>
            <div className="mt-3 space-y-2.5">
              {user.socialAccounts.length === 0 && (
                <p className="text-xs text-[#475569]">No social accounts linked yet.</p>
              )}
              {user.socialAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
                >
                  <div className="flex items-center gap-2.5">
                    <PlatformPill platform={acc.platform} />
                    <div>
                      <p className="font-mono-num text-sm font-bold text-[#0F172A]">
                        @{acc.handle}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                        {acc.verifiedAt ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#059669]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Verified
                          </span>
                        ) : (
                          <span className="font-bold text-amber-700">
                            Pending Bio Code:{" "}
                            <code className="rounded bg-amber-100 px-1.5 py-0.5">
                              {acc.bioCode}
                            </code>
                          </span>
                        )}
                        {acc.analyticsEnabled && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-[#2563EB]">
                            OAuth Owner Analytics Active
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!acc.verifiedAt && (
                      <button
                        type="button"
                        disabled={busySocial}
                        onClick={() => verifyBioCode(acc.id)}
                        className="rounded-full bg-[#059669] px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        Verify Handle
                      </button>
                    )}
                    {acc.analyticsEnabled && (
                      <button
                        type="button"
                        onClick={() => disconnectOAuth(acc.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                      >
                        <Unlink className="h-3 w-3" aria-hidden="true" />
                        Disconnect OAuth
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Two-Tier Verification Methods */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Path A: Read-Only OAuth + Owner Analytics */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#2563EB]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Path A · Recommended
            </span>
            <h2 className="font-heading mt-2.5 text-base font-extrabold text-[#0F172A]">
              Read-Only OAuth + Owner Analytics
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">
              Unlocks OAuth-gated campaigns and prevents false bot flags. Scopes requested:{" "}
              <code className="rounded bg-slate-100 px-1">instagram_business_basic</code>,{" "}
              <code className="rounded bg-slate-100 px-1">instagram_business_manage_insights</code> or{" "}
              <code className="rounded bg-slate-100 px-1">youtube.readonly</code>,{" "}
              <code className="rounded bg-slate-100 px-1">yt-analytics.readonly</code>. Never requests posting access.
            </p>

            <form onSubmit={connectOAuth} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(["INSTAGRAM", "YOUTUBE"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setOauthPlatform(p)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      oauthPlatform === p
                        ? "border-[#0A0A0A] bg-[#0A0A0A] text-white"
                        : "border-[#E2E8F0] text-[#475569]"
                    }`}
                  >
                    {p === "INSTAGRAM" ? "Instagram Creator/Biz" : "YouTube Channel"}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                value={oauthHandle}
                onChange={(e) => setOauthHandle(e.target.value)}
                placeholder="@yourhandle"
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busySocial}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-4 py-2.5 text-xs font-bold text-white"
              >
                <Link2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Connect Read-Only OAuth
              </button>
            </form>
          </section>

          {/* Path B: 1-Time Bio Code */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#059669]">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Path B · 1-Time Bio Code
            </span>
            <h2 className="font-heading mt-2.5 text-base font-extrabold text-[#0F172A]">
              Bio Code Ownership Verification
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">
              Generate a unique <code className="rounded bg-slate-100 px-1">CLIPPIN-XXXX</code> code,
              paste it into your IG bio, YT channel description, or X bio, verify once, and remove it.
            </p>

            <form onSubmit={initBioCode} className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {(["INSTAGRAM", "YOUTUBE", "X"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setBioPlatform(p)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      bioPlatform === p
                        ? "border-[#0A0A0A] bg-[#0A0A0A] text-white"
                        : "border-[#E2E8F0] text-[#475569]"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                value={bioHandle}
                onChange={(e) => setBioHandle(e.target.value)}
                placeholder="@yourhandle"
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busySocial}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-[#0F172A] hover:bg-slate-100"
              >
                Generate Bio Verification Code
              </button>
            </form>
          </section>
        </div>
      </div>
    </WorkspaceShell>
  );
}
