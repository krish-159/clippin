import { NextRequest, NextResponse } from "next/server";
import { GST_ON_FEE_PCT } from "@/lib/guardrails";
import { recordCampaignEscrowFunding, reverseFailedWithdrawal } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";
import { verifyTimingSafeHmacHex } from "@/lib/razorpay";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "";

    if (process.env.PAYMENT_MODE === "live") {
      if (!webhookSecret) {
        console.error("RAZORPAY_WEBHOOK_SECRET missing in PAYMENT_MODE=live");
        return NextResponse.json(
          { error: "Webhook verification not configured" },
          { status: 500 }
        );
      }
      if (!verifyTimingSafeHmacHex(rawBody, webhookSecret, signature)) {
        return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
      }
    }

    const event = JSON.parse(rawBody);
    const eventName = event.event as string;

    if (eventName === "payment.captured") {
      const entity = event.payload?.payment?.entity;
      const campaignId = entity?.notes?.campaignId as string | undefined;
      const capturedAmountPaise = BigInt(entity?.amount ?? 0);

      if (campaignId && entity?.id) {
        const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
        if (campaign) {
          const fee = BigInt(
            Math.round((Number(campaign.budgetPaise) * campaign.platformFeePct) / 100)
          );
          const gst = BigInt(Math.round((Number(fee) * GST_ON_FEE_PCT) / 100));
          const expectedTotal = campaign.budgetPaise + fee + gst;

          if (capturedAmountPaise > 0n && capturedAmountPaise < expectedTotal) {
            return NextResponse.json(
              { error: "Captured amount is less than required escrow total." },
              { status: 400 }
            );
          }

          await recordCampaignEscrowFunding({
            campaignId: campaign.id,
            budgetPaise: campaign.budgetPaise,
            platformFeePaise: fee,
            gstOnFeePaise: gst,
            paymentId: entity.id,
          });
        }
      }
    } else if (eventName === "payout.processed") {
      const rpxId = event.payload?.payout?.entity?.id as string | undefined;
      if (rpxId) {
        await prisma.payout.updateMany({
          where: { razorpayxPayoutId: rpxId },
          data: { status: "COMPLETED" },
        });
      }
    } else if (eventName === "payout.failed" || eventName === "payout.reversed") {
      const rpxId = event.payload?.payout?.entity?.id as string | undefined;
      const reason =
        event.payload?.payout?.entity?.status_details?.description || "Bank/UPI transfer failed";
      if (rpxId) {
        const payout = await prisma.payout.findUnique({
          where: { razorpayxPayoutId: rpxId },
        });
        if (payout) {
          await reverseFailedWithdrawal(payout.id, reason);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
