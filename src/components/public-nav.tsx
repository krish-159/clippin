"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BrandLogo } from "./brand-mark";
import { useAppUI } from "./providers";

export function PublicNav() {
  const { openAuthModal } = useAppUI();

  const { data: me } = useQuery<{ user: { id: string; name: string } | null }>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link href="/" aria-label="clippin.in home">
          <BrandLogo />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-6 text-sm font-semibold text-[#475569] md:flex">
          <Link href="/discover" className="transition hover:text-[#0F172A]">
            Discover
          </Link>
          <a href="#how-it-works" className="transition hover:text-[#0F172A]">
            How it works
          </a>
          <Link href="/brand/campaigns/new" className="transition hover:text-[#0F172A]">
            For Brands
          </Link>
          <Link href="/leaderboard" className="transition hover:text-[#0F172A]">
            Leaderboard
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          {me?.user ? (
            <Link
              href="/feed"
              className="rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 sm:text-sm"
            >
              Open Workspace →
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openAuthModal("/feed")}
                className="rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 sm:text-sm"
              >
                Sign in
              </button>
              <Link
                href="/discover"
                className="rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 sm:text-sm"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
