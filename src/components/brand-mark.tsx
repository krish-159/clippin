import React from "react";
import { BadgeCheck, Clapperboard } from "lucide-react";

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="brand-gradient-bg flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-sm">
        <Clapperboard className="h-4 w-4" aria-hidden="true" />
      </span>
      {!compact && (
        <span className="font-heading text-lg font-extrabold tracking-tight text-[#0F172A]">
          clippin<span className="brand-gradient-text">.in</span>
        </span>
      )}
    </span>
  );
}

export function VerifiedBadge({ label = "Verified Brand" }: { label?: string }) {
  return (
    <span title={label} className="inline-flex items-center text-amber-500">
      <BadgeCheck className="h-4 w-4 fill-amber-100 stroke-amber-600" aria-label={label} />
    </span>
  );
}

export function PlatformPill({ platform }: { platform: string }) {
  if (platform === "INSTAGRAM") {
    return (
      <span className="inline-flex items-center rounded-full bg-pink-50 px-2 py-0.5 text-[11px] font-semibold text-pink-700 border border-pink-200/70">
        IG
      </span>
    );
  }
  if (platform === "YOUTUBE") {
    return (
      <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 border border-red-200/70">
        YT
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200">
      X
    </span>
  );
}
