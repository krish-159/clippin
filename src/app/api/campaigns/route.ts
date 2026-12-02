import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { AccessMode, CampaignStatus, PayoutModel, Prisma, SocialPlatform } from "@prisma/client";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import {
  campaignCreateSchema,
  STANDARD_PLATFORM_FEE_PCT,
  validateCampaignGuardrails,
  VERIFIED_PLATFORM_FEE_PCT,
} from "@/lib/guardrails";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() || "";
    const type = sp.get("type") || "ALL"; // ALL | CLIPPING | UGC
    const sort = sp.get("sort") || "newest"; // newest | highest_cpm | highest_budget | most_creators
    const model = sp.get("model") || "ALL"; // ALL | CPM | PER_POST | POOL | RETAINER
    const category = sp.get("category") || "ALL";
    const budgetBand = sp.get("budgetBand") || "ANY"; // ANY | UNDER_10K | 10K_1L | 1L_PLUS
    const platform = sp.get("platform") || "ALL"; // ALL | INSTAGRAM | YOUTUBE | X
    const mine = sp.get("mine") === "true";
    const cursor = sp.get("cursor") || undefined;
    const limit = Math.min(24, Math.max(6, Number(sp.get("limit") || "12")));

    const where: Prisma.CampaignWhereInput = {};

    if (mine) {
      const user = await getCurrentUser();
      if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      const orgIds = user.organizations.map((o) => o.id);
      where.orgId = { in: orgIds };
    } else {
      where.status = CampaignStatus.LIVE;
      where.accessMode = { not: AccessMode.PRIVATE };
    }

    if (q) {
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { goal: { contains: q, mode: "insensitive" } },
        { category: { contains: q, mode: "insensitive" } },
        { org: { name: { contains: q, mode: "insensitive" } } },
      ];
    }

    if (type === "CLIPPING" || type === "UGC") {
      where.format = type;
    }

    if (["CPM", "PER_POST", "POOL", "RETAINER"].includes(model)) {
      where.model = model as PayoutModel;
    }

    if (category && category !== "ALL") {
      where.category = category;
    }

    if (budgetBand === "UNDER_10K") {
      where.budgetPaise = { lt: 1_000_000n };
    } else if (budgetBand === "10K_1L") {
      where.budgetPaise = { gte: 1_000_000n, lte: 10_000_000n };
    } else if (budgetBand === "1L_PLUS") {
      where.budgetPaise = { gt: 10_000_000n };
    }

    if (["INSTAGRAM", "YOUTUBE", "X"].includes(platform)) {
      where.platforms = { has: platform as SocialPlatform };
    }

    let orderBy: Prisma.CampaignOrderByWithRelationInput = { createdAt: "desc" };
    if (sort === "highest_cpm") orderBy = { cpmPaise: "desc" };
    else if (sort === "highest_budget") orderBy = { budgetPaise: "desc" };
    else if (sort === "most_creators") orderBy = { memberships: { _count: "desc" } };

    const rows = await prisma.campaign.findMany({
      where,
      orderBy,
      include: {
        org: {
          select: {
            id: true,
            name: true,
            category: true,
            logoUrl: true,
            isVerified: true,
          },
        },
        _count: {
          select: { memberships: true, submissions: true },
        },
      },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const campaigns = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? campaigns[campaigns.length - 1]?.id ?? null : null;

    if (q && campaigns.length > 0 && !mine) {
      prisma.campaign
        .updateMany({
          where: { id: { in: campaigns.slice(0, 5).map((c) => c.id) } },
          data: {
            searchCount24h: { increment: 1 },
            searchCount7d: { increment: 1 },
            searchCount30d: { increment: 1 },
          },
        })
        .catch(() => {});
    }

    return NextResponse.json({
      campaigns: serializeBigInts(campaigns),
      nextCursor,
    });
  } catch (err) {
    console.error("GET /api/campaigns error:", err);
    return NextResponse.json({ error: "Failed to load campaigns" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to create a campaign." }, { status: 401 });

    const org = user.organizations[0];
    if (!org) {
      return NextResponse.json(
        { error: "Complete Brand onboarding first at /brand/onboarding." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const parsed = campaignCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Validation error", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const budgetPaise = Math.round(d.budgetRupees * 100);
    const cpmPaise = Math.round(d.cpmRupees * 100);
    const capPaise = Math.round(d.capRupees * 100);

    const guardrailCheck = validateCampaignGuardrails({
      budgetPaise,
      cpmPaise,
      capPaise,
    });
    if (!guardrailCheck.ok) {
      return NextResponse.json({ error: guardrailCheck.error }, { status: 400 });
    }

    const platformFeePct = org.isVerified
      ? VERIFIED_PLATFORM_FEE_PCT
      : STANDARD_PLATFORM_FEE_PCT;

    const campaign = await prisma.campaign.create({
      data: {
        orgId: org.id,
        title: d.title,
        goal: d.goal,
        language: d.language,
        category: d.category,
        thumbnailUrl: d.thumbnailUrl,
        model: d.model,
        format: d.format,
        accessMode: d.accessMode,
        platforms: d.platforms,
        cpmPaise: BigInt(cpmPaise),
        minViews: d.minViews,
        capPaise: BigInt(capPaise),
        budgetPaise: BigInt(budgetPaise),
        platformFeePct,
        botThreshold: d.botThreshold,
        requirePreApproval: d.requirePreApproval,
        requireOAuthAnalytics: d.requireOAuthAnalytics,
        inviteToken:
          d.accessMode === "PRIVATE"
            ? `inv_${crypto.randomBytes(6).toString("hex")}`
            : null,
        promoCode: d.promoCode || null,
        trackingUrl: d.trackingUrl || null,
        referenceLinksJson: d.referenceLinks,
        requirementsJson: d.requirements,
        questionsJson: d.questions.filter(Boolean),
        status: CampaignStatus.DRAFT,
        endsAt: new Date(d.endsAt),
      },
      include: { org: true },
    });

    return NextResponse.json({ ok: true, campaign: serializeBigInts(campaign) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/campaigns error:", err);
    return NextResponse.json({ error: "Failed to create campaign draft" }, { status: 500 });
  }
}
