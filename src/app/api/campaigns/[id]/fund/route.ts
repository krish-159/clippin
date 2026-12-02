import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { formatINRFromPaise } from "@/lib/format";
import { GST_ON_FEE_PCT } from "@/lib/guardrails";
import { recordCampaignEscrowFunding } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";
import { emitTickerEvent } from "@/lib/redis";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const action = (body.action as string) || "mock_confirm";

    const campaign = await prisma.campaign.findUnique({
      where: { id },
      include: { org: true },
    });
    if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

    const ownsOrg = user.organizations.some((o) => o.id === campaign.orgId);
    if (!ownsOrg) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const platformFeePaise = BigInt(
      Math.round((Number(campaign.budgetPaise) * campaign.platformFeePct) / 100)
    );
    const gstOnFeePaise = BigInt(
      Math.round((Number(platformFeePaise) * GST_ON_FEE_PCT) / 100)
    );
    const grandTotalPaise = campaign.budgetPaise + platformFeePaise + gstOnFeePaise;

    if (action === "create_order" && process.env.PAYMENT_MODE === "live") {
      return NextResponse.json({
        ok: true,
        mode: "live",
        orderId: `order_${crypto.randomBytes(8).toString("hex")}`,
        amountPaise: Number(grandTotalPaise),
        currency: "INR",
        keyId: process.env.RAZORPAY_KEY_ID || "",
      });
    }

    // Mock mode or instant escrow confirmation
    const paymentId = `pay_mock_${crypto.randomBytes(6).toString("hex")}`;
    await recordCampaignEscrowFunding({
      campaignId: campaign.id,
      budgetPaise: campaign.budgetPaise,
      platformFeePaise,
      gstOnFeePaise,
      paymentId,
    });

    const cpmStr = formatINRFromPaise(campaign.cpmPaise);
    await emitTickerEvent({
      eventType: "CAMPAIGN_LAUNCHED",
      firstNameOrHandle: campaign.org.name,
      actionSummary: `launched ${campaign.title.split("—")[0].trim()} · ${cpmStr}/1K`,
      stateName: user.stateName || "India",
      amountPaise: campaign.budgetPaise,
      campaignId: campaign.id,
    });

    const updated = await prisma.campaign.findUnique({
      where: { id: campaign.id },
      include: { org: true },
    });

    return NextResponse.json({
      ok: true,
      mode: process.env.PAYMENT_MODE === "live" ? "live" : "mock",
      paymentId,
      campaign: serializeBigInts(updated),
    });
  } catch (err) {
    console.error("POST /api/campaigns/[id]/fund error:", err);
    return NextResponse.json({ error: "Escrow funding failed" }, { status: 500 });
  }
}
