export interface CreatorLevel {
  tier: number;
  name: string;
  minViews: number;
  nextViews: number | null;
  badgeColor: string;
  perks: string;
}

export const CREATOR_LEVELS: CreatorLevel[] = [
  {
    tier: 1,
    name: "Junior Artist",
    minViews: 0,
    nextViews: 10_000,
    badgeColor: "#64748B",
    perks: "Open & Application campaigns · Standard 7+3d settlement",
  },
  {
    tier: 2,
    name: "Side Character",
    minViews: 10_000,
    nextViews: 100_000,
    badgeColor: "#0EA5E9",
    perks: "Priority brand application badge · Poll creation unlocked",
  },
  {
    tier: 3,
    name: "Main Character",
    minViews: 100_000,
    nextViews: 500_000,
    badgeColor: "#2563EB",
    perks: "Early access to ₹45+/1K campaigns · Faster review queue",
  },
  {
    tier: 4,
    name: "Superstar",
    minViews: 500_000,
    nextViews: 2_000_000,
    badgeColor: "#7C3AED",
    perks: "Invite-only Private campaigns · Retainer eligibility",
  },
  {
    tier: 5,
    name: "Megastar",
    minViews: 2_000_000,
    nextViews: 10_000_000,
    badgeColor: "#EA580C",
    perks: "Dedicated Creator Manager · 48h express payouts",
  },
  {
    tier: 6,
    name: "Thalaiva",
    minViews: 10_000_000,
    nextViews: null,
    badgeColor: "#059669",
    perks: "0% withdrawal fee · Direct brand retainers & VIP pool drops",
  },
];

export function getCreatorLevel(approvedViewsTotal: number | bigint): CreatorLevel & {
  progressPct: number;
  viewsToNext: number;
} {
  const views = typeof approvedViewsTotal === "bigint" ? Number(approvedViewsTotal) : approvedViewsTotal;
  let current = CREATOR_LEVELS[0];
  for (const lvl of CREATOR_LEVELS) {
    if (views >= lvl.minViews) current = lvl;
  }
  if (current.nextViews === null) {
    return { ...current, progressPct: 100, viewsToNext: 0 };
  }
  const span = current.nextViews - current.minViews;
  const gained = Math.max(0, views - current.minViews);
  const progressPct = Math.min(100, Math.round((gained / span) * 100));
  return {
    ...current,
    progressPct,
    viewsToNext: Math.max(0, current.nextViews - views),
  };
}

/**
 * Format integer paise as Indian Rupees (e.g. 550000 -> "₹5,500", 14250050 -> "₹1,42,500.50")
 */
export function formatINRFromPaise(
  paise: number | bigint,
  options?: { compact?: boolean; decimals?: boolean }
): string {
  const numPaise = typeof paise === "bigint" ? Number(paise) : paise;
  const rupees = numPaise / 100;

  if (options?.compact) {
    if (rupees >= 10_000_000) return `₹${(rupees / 10_000_000).toFixed(1).replace(/\.0$/, "")}Cr`;
    if (rupees >= 100_000) return `₹${(rupees / 100_000).toFixed(1).replace(/\.0$/, "")}L`;
    if (rupees >= 1_000) return `₹${(rupees / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }

  const showDecimals = options?.decimals ?? numPaise % 100 !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(rupees);
}

/**
 * Format view counts in Indian full commas (15,64,175) or compact (4.4M, 1.4L, 12.5K)
 */
export function formatViews(views: number | bigint, compact = false): string {
  const n = typeof views === "bigint" ? Number(views) : views;
  if (compact) {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 100_000) return `${(n / 100_000).toFixed(1).replace(/\.0$/, "")}L`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
    return `${n}`;
  }
  return new Intl.NumberFormat("en-IN").format(n);
}

export function formatRelativeTime(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function getIstDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getCurrentIsoWeekKey(date = new Date()): string {
  const istStr = getIstDateString(date);
  const d = new Date(`${istStr}T00:00:00Z`);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function getTimeUntilMondayIstReset(): string {
  const now = new Date();
  const istNow = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const day = istNow.getDay(); // 0=Sun, 1=Mon...
  const daysUntilMon = day === 0 ? 1 : 8 - day;
  const nextMon = new Date(istNow);
  nextMon.setDate(istNow.getDate() + daysUntilMon);
  nextMon.setHours(0, 0, 0, 0);
  const diffMs = Math.max(0, nextMon.getTime() - istNow.getTime());
  const d = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const h = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  const m = Math.floor((diffMs / (1000 * 60)) % 60);
  return `${d}d ${h}h ${m}m`;
}
