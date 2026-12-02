import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, getCurrentUser, serializeBigInts } from "@/lib/auth";
import { formatINRFromPaise } from "@/lib/format";
import { GST_ON_FEE_PCT } from "@/lib/guardrails";
import { recordCampaignEscrowFunding } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";
import { createLiveRazorpayOrder, verifyTimingSafeHmacHex } from "@/lib/razorpay";
import { emitTickerEvent } from "@/lib/redis";

export async function POST(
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
    const body = await req.json().catch(() => ({}));
    const action = (body.action as string) || "mock_confirm";
    const isLive = process.env.PAYMENT_MODE === "live";

    const campaign = await prisma.campaign.findUnique({
      where: { id },
      include: { org: true },
    });
    if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

    const ownsOrg = user.organizations.some((o) => o.id === campaign.orgId);
    if (!ownsOrg) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    if (campaign.status === "LIVE") {
      return NextResponse.json({ ok: true, campaign: serializeBigInts(campaign) });
    }

    const platformFeePaise = BigInt(
      Math.round((Number(campaign.budgetPaise) * campaign.platformFeePct) / 100)
    );
    const gstOnFeePaise = BigInt(
      Math.round((Number(platformFeePaise) * GST_ON_FEE_PCT) / 100)
    );
    const grandTotalPaise = campaign.budgetPaise + platformFeePaise + gstOnFeePaise;

    // 1. Live Razorpay Order Creation
    if (action === "create_order") {
      if (!isLive) {
        return NextResponse.json({
          ok: true,
          mode: "mock",
          orderId: `order_mock_${crypto.randomBytes(6).toString("hex")}`,
          amountPaise: Number(grandTotalPaise),
          currency: "INR",
          keyId: "",
        });
      }

      const order = await createLiveRazorpayOrder({
        amountPaise: Number(grandTotalPaise),
        receipt: `cmp_${campaign.id}`,
        campaignId: campaign.id,
      });

      await prisma.campaign.update({
        where: { id: campaign.id },
        data: { razorpayOrderId: order.id },
      });

      return NextResponse.json({
        ok: true,
        mode: "live",
        orderId: order.id,
        amountPaise: order.amount,
        currency: order.currency,
        keyId: process.env.RAZORPAY_KEY_ID || "",
      });
    }

    // 2. Live Razorpay Checkout Signature Verification
    if (action === "verify_payment") {
      const orderId = String(body.razorpay_order_id || "");
      const paymentId = String(body.razorpay_payment_id || "");
      const signature = String(body.razorpay_signature || "");
      const keySecret = process.env.RAZORPAY_KEY_SECRET || "";

      if (isLive) {
        if (!campaign.razorpayOrderId || campaign.razorpayOrderId !== orderId) {
          return NextResponse.json({ error: "Order ID mismatch" }, { status: 400 });
        }
        const okSig = verifyTimingSafeHmacHex(`${orderId}|${paymentId}`, keySecret, signature);
        if (!okSig) {
          return NextResponse.json({ error: "Invalid Razorpay payment signature" }, { status: 401 });
        }
      }

      await recordCampaignEscrowFunding({
        campaignId: campaign.id,
        budgetPaise: campaign.budgetPaise,
        platformFeePaise,
        gstOnFeePaise,
        paymentId: paymentId || `pay_verified_${crypto.randomBytes(6).toString("hex")}`,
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
      return NextResponse.json({ ok: true, mode: isLive ? "live" : "mock", campaign: serializeBigInts(updated) });
    }

    // 3. Mock Payment Confirmation (STRICTLY FORBIDDEN IN LIVE MODE)
    if (isLive) {
      return NextResponse.json(
        { error: "Mock escrow confirmation is disabled when PAYMENT_MODE=live." },
        { status: 403 }
      );
    }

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
      mode: "mock",
      paymentId,
      campaign: serializeBigInts(updated),
    });
  } catch (err) {
    console.error("POST /api/campaigns/[id]/fund error:", err);
    return NextResponse.json({ error: "Escrow funding failed" }, { status: 500 });
  }
}
