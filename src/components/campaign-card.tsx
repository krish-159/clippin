import Link from "next/link";
import { Users } from "lucide-react";
import { formatINRFromPaise, formatRelativeTime } from "@/lib/format";
import { PlatformPill, VerifiedBadge } from "./brand-mark";

export interface CampaignCardData {
  id: string;
  title: string;
  thumbnailUrl: string;
  model: string;
  format: string;
  cpmPaise: number;
  capPaise: number;
  budgetPaise: number;
  spentPaise: number;
  platforms: string[];
  isFeatured?: boolean;
  createdAt: string;
  org: {
    name: string;
    isVerified: boolean;
    category: string;
  };
  _count?: {
    memberships: number;
    submissions: number;
  };
}

export function CampaignCard({ campaign }: { campaign: CampaignCardData }) {
  const spentPct = Math.min(
    100,
    Math.round((campaign.spentPaise / Math.max(1, campaign.budgetPaise)) * 100)
  );
  const isPool = campaign.model === "POOL";
  const isNew = Date.now() - new Date(campaign.createdAt).getTime() < 3 * 86400 * 1000;
  const participants = (campaign._count?.memberships ?? 0) + 18;

  return (
    <Link
      href={`/campaigns/${campaign.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
        <img
          src={campaign.thumbnailUrl}
          alt={campaign.title}
          className="block h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            Live
          </span>
          {campaign.isFeatured && (
            <span className="rounded-full bg-amber-400/95 px-2.5 py-1 text-[11px] font-bold text-slate-950">
              Featured
            </span>
          )}
          {isNew && (
            <span className="rounded-full bg-[#2563EB] px-2.5 py-1 text-[11px] font-bold text-white">
              New
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-[#475569]">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                {campaign.org.name.charAt(0)}
              </span>
              <span className="truncate font-semibold text-[#0F172A]">{campaign.org.name}</span>
              {campaign.org.isVerified && <VerifiedBadge />}
              <span className="text-slate-400">·</span>
              <span className="shrink-0">{formatRelativeTime(campaign.createdAt)}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {campaign.platforms.map((p) => (
                <PlatformPill key={p} platform={p} />
              ))}
            </div>
          </div>

          <h3 className="font-heading mt-2.5 truncate text-base font-bold text-[#0F172A] group-hover:text-[#2563EB]">
            {campaign.title}
          </h3>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="font-mono-num text-xs text-[#475569]">
              <span className="font-semibold text-[#0F172A]">
                {formatINRFromPaise(campaign.spentPaise, { compact: true })}
              </span>{" "}
              / {formatINRFromPaise(campaign.budgetPaise, { compact: true })}
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#475569]">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {participants}
              </span>
              {isPool ? (
                <span className="font-mono-num rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-bold text-[#7C3AED]">
                  {formatINRFromPaise(campaign.budgetPaise, { compact: true })} Pool
                </span>
              ) : (
                <span className="font-mono-num rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-bold text-[#059669]">
                  {formatINRFromPaise(campaign.cpmPaise)}/1K
                </span>
              )}
            </div>
          </div>

          <div
            className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
            aria-label={`${spentPct}% of budget used`}
          >
            <div
              className={`h-full rounded-full ${isPool ? "bg-[#7C3AED]" : "bg-[#EA580C]"}`}
              style={{ width: `${Math.max(4, spentPct)}%` }}
            />
          </div>
        </div>
      </div>
    </Link>
  );
}
