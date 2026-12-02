"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  Compass,
  FileCheck2,
  Flame,
  LayoutDashboard,
  LogOut,
  Megaphone,
  PlusCircle,
  Receipt,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserCheck,
  Wallet,
} from "lucide-react";
import { formatViews, getCreatorLevel } from "@/lib/format";
import { BrandLogo } from "./brand-mark";
import { LiveTicker, TickerItem } from "./live-ticker";
import { TopRankingsWidget } from "./top-rankings-widget";
import { useAppUI } from "./providers";

interface MeResponse {
  user: {
    id: string;
    name: string;
    stateName: string | null;
    approvedViewsTotal: number;
    roles: string[];
    organizations: Array<{ id: string; name: string; isVerified: boolean }>;
  } | null;
  notifications: Array<{
    id: string;
    title: string;
    body: string;
    linkUrl: string | null;
    isRead: boolean;
  }>;
}

const CREATOR_NAV = [
  { href: "/feed", label: "Feed", icon: Flame },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/submissions", label: "Submissions", icon: FileCheck2 },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/settings", label: "Settings", icon: Settings },
];

const BRAND_NAV = [
  { href: "/brand/onboarding", label: "Dashboard & Brand", icon: LayoutDashboard },
  { href: "/brand/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/brand/campaigns/new", label: "Launch Campaign", icon: PlusCircle },
  { href: "/brand/applications", label: "Applications", icon: UserCheck },
  { href: "/brand/review", label: "Review Queue", icon: ShieldAlert },
  { href: "/brand/billing", label: "Escrow & Billing", icon: Receipt },
  { href: "/discover", label: "Marketplace", icon: Compass },
];

export function WorkspaceShell({
  children,
  initialTicker = [],
}: {
  children: React.ReactNode;
  initialTicker?: TickerItem[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { openAuthModal } = useAppUI();

  const isBrandPath = pathname.startsWith("/brand");
  const [mode, setMode] = useState<"creator" | "brand">(isBrandPath ? "brand" : "creator");
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: me } = useQuery<MeResponse>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null, notifications: [] };
      return res.json();
    },
  });

  const user = me?.user ?? null;
  const notifications = me?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const levelInfo = getCreatorLevel(user?.approvedViewsTotal ?? 0);

  const isAdmin = Boolean(user?.roles?.includes("ADMIN"));
  const activeNav =
    mode === "brand"
      ? isAdmin
        ? [...BRAND_NAV, { href: "/admin", label: "Trust & Safety", icon: ShieldCheck }]
        : BRAND_NAV
      : CREATOR_NAV;

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    await queryClient.invalidateQueries({ queryKey: ["me"] });
    router.push("/");
  }

  async function handleToggleNotif() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && unreadCount > 0) {
      await fetch("/api/notifications/read", { method: "POST" });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    }
  }

  return (
    <div className="min-h-dvh bg-[#F8FAFC]">
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 pb-24 pt-4 md:grid-cols-[248px_minmax(0,1fr)] md:pb-10 xl:grid-cols-[256px_minmax(0,1fr)_320px]">
        {/* Floating Left Sidebar */}
        <aside className="hidden md:block">
          <div className="sticky top-4 flex max-h-[calc(100dvh-2rem)] flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
            <div>
              <div className="flex items-center justify-between">
                <Link href="/" aria-label="clippin.in home">
                  <BrandLogo />
                </Link>
                <div className="relative">
                  <button
                    type="button"
                    onClick={handleToggleNotif}
                    aria-label="Notifications"
                    className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] hover:bg-slate-50"
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    {unreadCount > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#EA580C]" />
                    )}
                  </button>
                  {notifOpen && (
                    <div className="absolute left-0 top-11 z-50 w-72 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xl">
                      <p className="text-xs font-bold text-[#0F172A]">Notifications</p>
                      <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <p className="py-3 text-xs text-[#475569]">No notifications yet.</p>
                        ) : (
                          notifications.map((n) => (
                            <Link
                              key={n.id}
                              href={n.linkUrl || "/feed"}
                              onClick={() => setNotifOpen(false)}
                              className="block rounded-xl bg-[#F8FAFC] p-2.5 text-xs hover:bg-slate-100"
                            >
                              <p className="font-bold text-[#0F172A]">{n.title}</p>
                              <p className="mt-0.5 text-[#475569]">{n.body}</p>
                            </Link>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Segmented Creator | Brand Mode Switcher */}
              <div
                role="tablist"
                aria-label="Workspace mode"
                className="mt-4 grid grid-cols-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-1 text-xs font-bold"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "creator"}
                  onClick={() => {
                    setMode("creator");
                    if (pathname.startsWith("/brand")) router.push("/feed");
                  }}
                  className={`rounded-full py-1.5 transition ${
                    mode === "creator"
                      ? "bg-[#0A0A0A] text-white shadow-xs"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Creator
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "brand"}
                  onClick={() => {
                    setMode("brand");
                    if (!pathname.startsWith("/brand")) {
                      const hasOrg = (user?.organizations?.length ?? 0) > 0;
                      router.push(hasOrg ? "/brand/review" : "/brand/onboarding");
                    }
                  }}
                  className={`rounded-full py-1.5 transition ${
                    mode === "brand"
                      ? "bg-[#0A0A0A] text-white shadow-xs"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Brand
                </button>
              </div>

              <nav aria-label="Workspace navigation" className="mt-4 space-y-1">
                {activeNav.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                        active
                          ? "bg-[#0A0A0A] text-white"
                          : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="mt-6 border-t border-[#E2E8F0] pt-4">
              {user ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#0F172A]">{user.name}</p>
                    <span
                      className="mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: levelInfo.badgeColor }}
                    >
                      {levelInfo.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    aria-label="Sign out"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] hover:bg-slate-50"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal(pathname)}
                  className="w-full rounded-full bg-[#0A0A0A] px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Sign in with WhatsApp
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <main className="min-w-0">
          {/* Mobile top header */}
          <header className="mb-4 flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 md:hidden">
            <Link href="/">
              <BrandLogo />
            </Link>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = mode === "creator" ? "brand" : "creator";
                  setMode(next);
                  router.push(next === "brand" ? "/brand/campaigns/new" : "/feed");
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F172A]"
              >
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                {mode === "creator" ? "Switch to Brand" : "Switch to Creator"}
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={() => openAuthModal(pathname)}
                  className="rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  Sign in
                </button>
              )}
            </div>
          </header>

          {children}
        </main>

        {/* Sticky Right Rail */}
        <aside className="hidden xl:block">
          <div className="sticky top-4 space-y-4">
            <LiveTicker initialEvents={initialTicker} />
            <TopRankingsWidget />

            {/* My Level Progress Card */}
            <section
              aria-label="Creator level progress"
              className="rounded-2xl border border-[#E2E8F0] bg-white p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                  MY LEVEL
                </span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                  style={{ backgroundColor: levelInfo.badgeColor }}
                >
                  Tier {levelInfo.tier} · {levelInfo.name}
                </span>
              </div>
              <p className="font-mono-num mt-2 text-lg font-extrabold text-[#0F172A]">
                {formatViews(user?.approvedViewsTotal ?? 0)} approved views
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="brand-gradient-bg h-full rounded-full transition-all"
                  style={{ width: `${Math.max(4, levelInfo.progressPct)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-[#475569]">
                {levelInfo.nextViews
                  ? `${formatViews(levelInfo.viewsToNext)} more views to next tier`
                  : "Maximum Thalaiva tier unlocked · 0% withdrawal fee"}
              </p>
            </section>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Thumb-Friendly Bottom Navigation (< 768px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#E2E8F0] bg-white/95 py-1.5 backdrop-blur md:hidden"
      >
        {[
          { href: "/feed", label: "Feed", icon: Flame },
          { href: "/discover", label: "Discover", icon: Compass },
          { href: "/submissions", label: "Submit", icon: PlusCircle },
          { href: "/wallet", label: "Wallet", icon: Wallet },
          { href: "/settings", label: "Profile", icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold ${
                active ? "text-[#0A0A0A]" : "text-[#475569]"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
