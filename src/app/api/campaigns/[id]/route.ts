import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, getCurrentUser, serializeBigInts } from "@/lib/auth";
import { getAccountBalancePaise, postBalancedLedgerTx } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";

const patchSchema = z.object({
  status: z.enum(["LIVE", "PAUSED", "COMPLETED"]),
});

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
      inviteToken: isOwner ? campaign.inviteToken : null,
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!assertSameOrigin(req)) {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status transition" }, { status: 400 });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id },
      include: { org: true },
    });
    if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

    const isOwner = user.organizations.some((o) => o.id === campaign.orgId);
    if (!isOwner && !user.roles.includes("ADMIN")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (campaign.status === "DRAFT") {
      return NextResponse.json(
        { error: "Fund escrow first before changing campaign status." },
        { status: 400 }
      );
    }
    if (campaign.status === "COMPLETED") {
      return NextResponse.json(
        { error: "Completed campaigns cannot be reopened." },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.status === "COMPLETED") {
        const unspent = await getAccountBalancePaise(tx, "BRAND_ESCROW", campaign.id);
        if (unspent > 0n) {
          await postBalancedLedgerTx(tx, `close_refund_${campaign.id}`, [
            {
              accountType: "BRAND_ESCROW",
              ownerId: campaign.id,
              deltaPaise: -unspent,
              metadata: { reason: "MANUAL_COMPLETE" },
            },
            {
              accountType: "CREATOR_AVAILABLE",
              ownerId: campaign.org.ownerId,
              deltaPaise: unspent,
              metadata: { campaignId: campaign.id, type: "BRAND_ESCROW_REFUND" },
            },
          ]);
        }
      }

      return tx.campaign.update({
        where: { id: campaign.id },
        data: { status: parsed.data.status },
      });
    });

    return NextResponse.json({ ok: true, campaign: serializeBigInts(updated) });
  } catch (err) {
    console.error("PATCH /api/campaigns/[id] error:", err);
    return NextResponse.json({ error: "Failed to update campaign" }, { status: 500 });
  }
}
