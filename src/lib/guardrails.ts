import { z } from "zod";
import { SocialPlatform } from "@prisma/client";

// Hard-coded financial guardrails (all values in integer paise)
export const MIN_CAMPAIGN_BUDGET_PAISE = 200_000; // ₹2,000
export const MAX_CAMPAIGN_BUDGET_PAISE = 50_000_000; // ₹5,00,000
export const MIN_CPM_PAISE = 3_000; // ₹30 per 1K views
export const MAX_CAP_TO_BUDGET_RATIO = 0.5; // Hard reject > 50% of budget
export const MIN_WITHDRAWAL_PAISE = 1_000; // ₹10
export const WITHDRAWAL_FEE_PCT = 5; // 5% withdrawal fee
export const STANDARD_PLATFORM_FEE_PCT = 10;
export const VERIFIED_PLATFORM_FEE_PCT = 8;
export const GST_ON_FEE_PCT = 18;

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
export const INDIAN_PHONE_REGEX = /^\+91[6-9]\d{9}$/;

export const REJECTION_REASONS: Record<
  string,
  { code: string; label: string; description: string }
> = {
  OFF_BRIEF: {
    code: "OFF_BRIEF",
    label: "Off Brief",
    description: "Clip does not follow the campaign's brief, language, or hook guidelines.",
  },
  MISSING_DISCLOSURE: {
    code: "MISSING_DISCLOSURE",
    label: "Missing ASCI Disclosure",
    description: "Missing mandatory #ad / #collab / #sponsored disclosure required by ASCI.",
  },
  REUSED_CLIP: {
    code: "REUSED_CLIP",
    label: "Reused / Duplicate Clip",
    description: "Video was previously uploaded or repurposed from another campaign.",
  },
  MISLEADING_CLAIM: {
    code: "MISLEADING_CLAIM",
    label: "Prohibited / Misleading Claim",
    description: "Contains a claim explicitly prohibited in the brand brief.",
  },
  LOW_QUALITY: {
    code: "LOW_QUALITY",
    label: "Low Audio / Video Quality",
    description: "Blurry visuals, unreadable captions, or broken audio sync.",
  },
  WRONG_PRODUCT: {
    code: "WRONG_PRODUCT",
    label: "Wrong Product / Asset",
    description: "Features an incorrect product, brand logo, or outdated offer.",
  },
  NON_GENUINE_VIEWS: {
    code: "NON_GENUINE_VIEWS",
    label: "Non-Genuine / Bot Views",
    description: "Traffic patterns failed authenticity review without verified analytics proof.",
  },
};

export const CAMPAIGN_CATEGORIES = [
  "Entertainment",
  "Tech",
  "Finance",
  "Podcasts",
  "Gaming",
  "Education",
  "Lifestyle",
  "D2C Brands",
] as const;

export const CAMPAIGN_LANGUAGES = [
  "Hinglish",
  "Hindi",
  "English",
  "Tamil",
  "Telugu",
  "Marathi",
  "Other",
] as const;

export const campaignCreateSchema = z
  .object({
    title: z.string().trim().min(5, "Title must be at least 5 characters").max(90),
    goal: z.string().trim().min(10, "Goal must be at least 10 characters").max(240),
    language: z.enum(CAMPAIGN_LANGUAGES),
    category: z.enum(CAMPAIGN_CATEGORIES),
    thumbnailUrl: z.string().trim().min(1, "Thumbnail URL is required"),
    model: z.enum(["CPM", "PER_POST", "POOL", "RETAINER"]),
    format: z.enum(["CLIPPING", "UGC", "SOUND", "LOGO"]),
    accessMode: z.enum(["OPEN", "APPLICATION", "PRIVATE"]),
    platforms: z
      .array(z.enum(["INSTAGRAM", "YOUTUBE", "X"]))
      .min(1, "Select at least one platform"),
    cpmRupees: z.coerce.number().min(30, "Minimum CPM floor is ₹30 per 1K views").max(10000),
    minViews: z.coerce.number().int().min(100).max(1_000_000).default(1000),
    capRupees: z.coerce.number().min(100, "Per-clip cap must be at least ₹100"),
    budgetRupees: z.coerce
      .number()
      .min(2000, "Minimum campaign budget is ₹2,000")
      .max(500000, "Maximum self-serve campaign budget is ₹5,00,000"),
    botThreshold: z.coerce.number().int().min(20).max(95).default(70),
    requirePreApproval: z.boolean().default(false),
    requireOAuthAnalytics: z.boolean().default(false),
    endsAt: z.string().min(1, "End date is required"),
    promoCode: z.string().trim().max(40).optional().or(z.literal("")),
    trackingUrl: z.string().trim().max(300).optional().or(z.literal("")),
    referenceLinks: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(60),
          url: z.string().trim().url("Must be a valid URL"),
        })
      )
      .max(4)
      .default([]),
    requirements: z.object({
      checklist: z.array(z.string().trim().min(2)).min(1, "Add at least 1 brief requirement"),
      mandatoryTags: z.array(z.string().trim()).default(["#ad"]),
      prohibitedClaims: z.array(z.string().trim()).default([]),
      hookAngles: z.array(z.string().trim()).default([]),
    }),
    questions: z.array(z.string().trim().max(180)).max(3).default([]),
  })
  .superRefine((data, ctx) => {
    const budgetPaise = Math.round(data.budgetRupees * 100);
    const capPaise = Math.round(data.capRupees * 100);
    const cpmPaise = Math.round(data.cpmRupees * 100);

    if (budgetPaise < MIN_CAMPAIGN_BUDGET_PAISE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetRupees"],
        message: "Budget must be at least ₹2,000.",
      });
    }
    if (cpmPaise < MIN_CPM_PAISE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["cpmRupees"],
        message: "Rate must be at least ₹30 per 1K views.",
      });
    }
    if (capPaise > Math.floor(budgetPaise * MAX_CAP_TO_BUDGET_RATIO)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["capRupees"],
        message: "Per-clip cap cannot exceed 50% of total campaign budget (10–15% recommended).",
      });
    }
    if (capPaise < cpmPaise) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["capRupees"],
        message: "Per-clip cap must be at least equal to the 1K view rate.",
      });
    }
  });

export function validateCampaignGuardrails(input: {
  budgetPaise: number;
  cpmPaise: number;
  capPaise: number;
}): { ok: true } | { ok: false; error: string } {
  if (!Number.isInteger(input.budgetPaise) || input.budgetPaise < MIN_CAMPAIGN_BUDGET_PAISE) {
    return { ok: false, error: "Campaign budget must be at least ₹2,000 (200000 paise)." };
  }
  if (!Number.isInteger(input.cpmPaise) || input.cpmPaise < MIN_CPM_PAISE) {
    return { ok: false, error: "Campaign rate floor is ₹30 per 1,000 views (3000 paise)." };
  }
  if (!Number.isInteger(input.capPaise) || input.capPaise <= 0) {
    return { ok: false, error: "Per-clip cap must be positive." };
  }
  if (input.capPaise > Math.floor(input.budgetPaise * MAX_CAP_TO_BUDGET_RATIO)) {
    return {
      ok: false,
      error: "Per-clip cap cannot exceed 50% of total campaign budget.",
    };
  }
  return { ok: true };
}

export function calculateCampaignCeilings(params: {
  budgetRupees: number;
  cpmRupees: number;
  capRupees: number;
  isVerifiedBrand?: boolean;
}) {
  const budgetPaise = Math.round(params.budgetRupees * 100);
  const cpmPaise = Math.max(1, Math.round(params.cpmRupees * 100));
  const capPaise = Math.max(1, Math.round(params.capRupees * 100));

  const maxPaidViews = Math.floor((budgetPaise / cpmPaise) * 1000);
  const maxViewsPerClip = Math.floor((capPaise / cpmPaise) * 1000);
  const minCreators = Math.ceil(budgetPaise / capPaise);
  const feePct = params.isVerifiedBrand ? VERIFIED_PLATFORM_FEE_PCT : STANDARD_PLATFORM_FEE_PCT;
  const platformFeePaise = Math.round((budgetPaise * feePct) / 100);
  const gstOnFeePaise = Math.round((platformFeePaise * GST_ON_FEE_PCT) / 100);
  const grandTotalPaise = budgetPaise + platformFeePaise + gstOnFeePaise;

  return {
    budgetPaise,
    cpmPaise,
    capPaise,
    maxPaidViews,
    maxViewsPerClip,
    minCreators,
    feePct,
    platformFeePaise,
    gstOnFeePaise,
    grandTotalPaise,
  };
}

export function calculateWithdrawalBreakdown(grossPaise: number, isThalaiva = false) {
  const feePct = isThalaiva ? 0 : WITHDRAWAL_FEE_PCT;
  const feePaise = Math.round((grossPaise * feePct) / 100);
  const netPaise = grossPaise - feePaise;
  return { grossPaise, feePaise, netPaise, feePct };
}

/**
 * Extracts a deterministic global anti-reuse canonical ID from a post URL.
 */
export function extractCanonicalPostId(
  platform: SocialPlatform,
  rawUrl: string
): { canonicalPostId: string; postId: string } | null {
  try {
    const trimmed = rawUrl.trim();
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split("/").filter(Boolean);

    if (platform === "INSTAGRAM") {
      if (!host.includes("instagram.com")) return null;
      const idx = parts.findIndex((p) => ["reel", "reels", "p"].includes(p));
      const code = idx >= 0 ? parts[idx + 1] : parts[0];
      if (!code || code.length < 4) return null;
      return { canonicalPostId: `IG:${code}`, postId: code };
    }

    if (platform === "YOUTUBE") {
      if (!host.includes("youtube.com") && !host.includes("youtu.be")) return null;
      let vid: string | null = null;
      if (host.includes("youtu.be")) {
        vid = parts[0] ?? null;
      } else if (parts[0] === "shorts" && parts[1]) {
        vid = parts[1];
      } else if (url.searchParams.get("v")) {
        vid = url.searchParams.get("v");
      }
      if (!vid || vid.length < 5) return null;
      return { canonicalPostId: `YT:${vid}`, postId: vid };
    }

    if (platform === "X") {
      if (!host.includes("x.com") && !host.includes("twitter.com")) return null;
      const statusIdx = parts.findIndex((p) => p === "status");
      const statusId = statusIdx >= 0 ? parts[statusIdx + 1] : null;
      if (!statusId || !/^\d{6,}$/.test(statusId)) return null;
      return { canonicalPostId: `X:${statusId}`, postId: statusId };
    }

    return null;
  } catch {
    return null;
  }
}

export function sanitizePostBody(text: string): { ok: boolean; reason?: string; clean: string } {
  const clean = text.trim();
  if (clean.length < 3) return { ok: false, reason: "Post is too short.", clean };
  if (clean.length > 600) return { ok: false, reason: "Post exceeds 600 characters.", clean };

  const blockedPatterns = [
    /buy\s+(real\s+)?views/i,
    /bot\s+views/i,
    /free\s+money\s+hack/i,
    /dm\s+for\s+paid\s+views/i,
    /smm\s*panel/i,
    /t\.me\/[a-z0-9_]+/i,
  ];
  for (const rx of blockedPatterns) {
    if (rx.test(clean)) {
      return {
        ok: false,
        reason: "Blocked by AI community moderation: promotional spam or inorganic engagement services are prohibited.",
        clean,
      };
    }
  }
  return { ok: true, clean };
}
