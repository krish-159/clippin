import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  socialAccountId: z.string().min(1, "Select a verified social account."),
  pitchText: z.string().trim().max(400).optional(),
  answers: z.array(z.string().trim().max(300)).max(3).optional(),
  inviteToken: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to join this campaign." }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid application" },
        { status: 400 }
      );
    }

    const campaign = await prisma.campaign.findUnique({ where: { id } });
    if (!campaign || campaign.status !== "LIVE") {
      return NextResponse.json({ error: "Campaign is not live." }, { status: 404 });
    }

    if (campaign.accessMode === "PRIVATE" && parsed.data.inviteToken !== campaign.inviteToken) {
      return NextResponse.json({ error: "Valid invite link required." }, { status: 403 });
    }

    const socialAccount = await prisma.socialAccount.findFirst({
      where: { id: parsed.data.socialAccountId, userId: user.id },
    });
    if (!socialAccount || !socialAccount.verifiedAt) {
      return NextResponse.json(
        { error: "Please verify your social handle in Settings before joining." },
        { status: 400 }
      );
    }

    if (!campaign.platforms.includes(socialAccount.platform)) {
      return NextResponse.json(
        { error: `This campaign accepts ${campaign.platforms.join(", ")} accounts.` },
        { status: 400 }
      );
    }

    if (campaign.requireOAuthAnalytics && !socialAccount.analyticsEnabled) {
      return NextResponse.json(
        {
          error:
            "This campaign requires OAuth Owner-Level Analytics. Connect Instagram or YouTube OAuth in Settings.",
        },
        { status: 400 }
      );
    }

    const autoAccept = campaign.accessMode === "OPEN" || campaign.accessMode === "PRIVATE";
    const membership = await prisma.campaignMembership.upsert({
      where: { campaignId_userId: { campaignId: id, userId: user.id } },
      create: {
        campaignId: id,
        userId: user.id,
        socialAccountId: socialAccount.id,
        pitchText: parsed.data.pitchText || null,
        answersJson: parsed.data.answers ?? [],
        status: autoAccept ? "ACCEPTED" : "PENDING",
        reviewedAt: autoAccept ? new Date() : null,
      },
      update: {
        socialAccountId: socialAccount.id,
        pitchText: parsed.data.pitchText || null,
        answersJson: parsed.data.answers ?? [],
      },
    });

    return NextResponse.json({
      ok: true,
      membership: serializeBigInts(membership),
    });
  } catch (err) {
    console.error("POST /api/campaigns/[id]/join error:", err);
    return NextResponse.json({ error: "Failed to join campaign" }, { status: 500 });
  }
}
