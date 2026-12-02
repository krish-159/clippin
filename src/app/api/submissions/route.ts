import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { evaluateBotScore } from "@/lib/anti-fraud";
import { assertSameOrigin, getCurrentUser, serializeBigInts } from "@/lib/auth";
import { getIstDateString } from "@/lib/format";
import { extractCanonicalPostId } from "@/lib/guardrails";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

const createSchema = z.object({
  campaignId: z.string().min(1),
  socialAccountId: z.string().min(1),
  platform: z.enum(["INSTAGRAM", "YOUTUBE", "X"]),
  postUrl: z.string().trim().min(10, "Enter a valid post URL."),
  confirmedChecklist: z.boolean().refine((v) => v === true, {
    message: "Confirm the pre-submit brief checklist before submitting.",
  }),
});

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const scope = req.nextUrl.searchParams.get("scope") || "creator"; // creator | brand_review

  if (scope === "brand_review") {
    const orgIds = user.organizations.map((o) => o.id);
    const whereClause = user.roles.includes("ADMIN")
      ? {}
      : { campaign: { orgId: { in: orgIds } } };

    const submissions = await prisma.submission.findMany({
      where: whereClause,
      orderBy: [{ botScore: "desc" }, { createdAt: "desc" }],
      include: {
        campaign: {
          select: {
            id: true,
            title: true,
            cpmPaise: true,
            capPaise: true,
            botThreshold: true,
            requirementsJson: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            stateName: true,
            approvedViewsTotal: true,
          },
        },
        socialAccount: {
          select: {
            id: true,
            platform: true,
            handle: true,
            followerCount: true,
            analyticsEnabled: true,
          },
        },
        snapshots: {
          orderBy: { istDate: "asc" },
          take: 14,
        },
      },
      take: 60,
    });

    return NextResponse.json({ submissions: serializeBigInts(submissions) });
  }

  // Creator's own submissions
  const submissions = await prisma.submission.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      campaign: {
        select: {
          id: true,
          title: true,
          thumbnailUrl: true,
          cpmPaise: true,
          capPaise: true,
          model: true,
          org: { select: { name: true, isVerified: true } },
        },
      },
      socialAccount: { select: { platform: true, handle: true } },
      snapshots: { orderBy: { istDate: "asc" }, take: 14 },
    },
  });

  return NextResponse.json({ submissions: serializeBigInts(submissions) });
}

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
    }
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to submit clips." }, { status: 401 });

    const rl = await checkRateLimit({ key: `submit:${user.id}`, limit: 15, windowSec: 3600 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Submission rate limit reached. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid submission payload" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const campaign = await prisma.campaign.findUnique({ where: { id: d.campaignId } });
    if (!campaign || campaign.status !== "LIVE") {
      return NextResponse.json({ error: "Campaign is not active." }, { status: 404 });
    }

    // 1. Check membership (auto-join if OPEN campaign)
    let membership = await prisma.campaignMembership.findUnique({
      where: { campaignId_userId: { campaignId: campaign.id, userId: user.id } },
    });

    const socialAccount = await prisma.socialAccount.findFirst({
      where: { id: d.socialAccountId, userId: user.id },
    });
    if (!socialAccount || !socialAccount.verifiedAt) {
      return NextResponse.json(
        { error: "Gate 1 failed: Selected social handle is not verified." },
        { status: 400 }
      );
    }
    if (socialAccount.platform !== d.platform) {
      return NextResponse.json(
        { error: "Gate 1 failed: Platform does not match verified social account." },
        { status: 400 }
      );
    }
    if (campaign.requireOAuthAnalytics && !socialAccount.analyticsEnabled) {
      return NextResponse.json(
        { error: "This campaign requires OAuth Analytics verification in Settings." },
        { status: 400 }
      );
    }

    if (!membership) {
      if (campaign.accessMode === "OPEN") {
        membership = await prisma.campaignMembership.create({
          data: {
            campaignId: campaign.id,
            userId: user.id,
            socialAccountId: socialAccount.id,
            status: "ACCEPTED",
            reviewedAt: new Date(),
          },
        });
      } else {
        return NextResponse.json(
          { error: "You must apply and be accepted into this campaign first." },
          { status: 403 }
        );
      }
    } else if (membership.status !== "ACCEPTED") {
      return NextResponse.json(
        { error: "Your campaign application is still pending approval." },
        { status: 403 }
      );
    }

    // 2. Canonical Post ID extraction + global anti-reuse uniqueness gate
    const extracted = extractCanonicalPostId(d.platform, d.postUrl);
    if (!extracted) {
      return NextResponse.json(
        { error: "Gate 2 failed: Enter a valid public Instagram Reel, YouTube Short, or X post URL." },
        { status: 400 }
      );
    }

    const duplicate = await prisma.submission.findUnique({
      where: { canonicalPostId: extracted.canonicalPostId },
      select: { id: true },
    });
    if (duplicate) {
      return NextResponse.json(
        {
          error:
            "Gate 2 failed: This post URL has already been submitted to a campaign on clippin.in.",
        },
        { status: 409 }
      );
    }

    // 3. Initial public post metadata check (mock mode seeds realistic starting metrics)
    const initialViews = process.env.SOCIAL_API_MODE === "live" ? 0 : 2450;
    const initialLikes = process.env.SOCIAL_API_MODE === "live" ? 0 : 185;
    const initialComments = process.env.SOCIAL_API_MODE === "live" ? 0 : 14;

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const evalRes = evaluateBotScore({
      views: initialViews,
      likes: initialLikes,
      comments: initialComments,
      shares: 18,
      saves: 24,
      likesHidden: false,
      prevViews: 0,
      deltaViews24h: initialViews,
      deltaLikes24h: initialLikes,
      creatorMedianViews: 15000,
      creatorAvgLikeRatio: 0.05,
      sharedDeviceOrIpAccounts: 1,
    });

    const earnedPaise = BigInt(
      Math.min(
        Number(campaign.capPaise),
        Math.floor((initialViews / 1000) * Number(campaign.cpmPaise))
      )
    );

    const submission = await prisma.submission.create({
      data: {
        campaignId: campaign.id,
        userId: user.id,
        socialAccountId: socialAccount.id,
        platform: d.platform,
        postUrl: d.postUrl,
        canonicalPostId: extracted.canonicalPostId,
        postedAt: new Date(),
        latestViews: initialViews,
        latestLikes: initialLikes,
        latestComments: initialComments,
        botScore: evalRes.score,
        fraudSignalsJson: evalRes.signals,
        earnedPaise,
        status: campaign.requirePreApproval ? "DRAFT_PENDING" : "PENDING_REVIEW",
        submittedIp: ip,
      },
    });

    await prisma.viewSnapshot.create({
      data: {
        submissionId: submission.id,
        istDate: getIstDateString(),
        views: initialViews,
        likes: initialLikes,
        comments: initialComments,
        shares: 18,
        saves: 24,
      },
    });

    return NextResponse.json(
      { ok: true, submission: serializeBigInts(submission) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/submissions error:", err);
    return NextResponse.json({ error: "Submission failed" }, { status: 500 });
  }
}
