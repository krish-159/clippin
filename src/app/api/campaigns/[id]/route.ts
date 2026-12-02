import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const inviteToken = req.nextUrl.searchParams.get("invite");
    const user = await getCurrentUser();

    const campaign = await prisma.campaign.findUnique({
      where: { id },
      include: {
        org: true,
        _count: { select: { memberships: true, submissions: true } },
      },
    });

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    const isOwner = user ? user.organizations.some((o) => o.id === campaign.orgId) : false;

    if (
      campaign.accessMode === "PRIVATE" &&
      !isOwner &&
      inviteToken !== campaign.inviteToken
    ) {
      // Check if user already has membership
      const existingMember = user
        ? await prisma.campaignMembership.findUnique({
            where: { campaignId_userId: { campaignId: id, userId: user.id } },
          })
        : null;
      if (!existingMember) {
        return NextResponse.json(
          { error: "This private campaign requires a valid invite link." },
          { status: 403 }
        );
      }
    }

    const membership = user
      ? await prisma.campaignMembership.findUnique({
          where: { campaignId_userId: { campaignId: id, userId: user.id } },
          include: { socialAccount: true },
        })
      : null;

    const unlocked = isOwner || membership?.status === "ACCEPTED";

    const responseCampaign = {
      ...campaign,
      referenceLinksJson: unlocked ? campaign.referenceLinksJson : [],
      promoCode: unlocked ? campaign.promoCode : null,
      trackingUrl: unlocked ? campaign.trackingUrl : null,
    };

    return NextResponse.json({
      campaign: serializeBigInts(responseCampaign),
      membership: serializeBigInts(membership),
      unlocked,
      isOwner,
    });
  } catch (err) {
    console.error("GET /api/campaigns/[id] error:", err);
    return NextResponse.json({ error: "Failed to load campaign" }, { status: 500 });
  }
}
