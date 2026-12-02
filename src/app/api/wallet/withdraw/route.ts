import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, getCurrentUser, serializeBigInts } from "@/lib/auth";
import { formatINRFromPaise, getCreatorLevel } from "@/lib/format";
import { MIN_WITHDRAWAL_PAISE, UPI_ID_REGEX } from "@/lib/guardrails";
import { initiateCreatorWithdrawal, reverseFailedWithdrawal } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { dispatchLiveRazorpayXPayout } from "@/lib/razorpay";
import { emitTickerEvent } from "@/lib/redis";

const schema = z.object({
  amountRupees: z.coerce.number().min(10, "Minimum withdrawal is ₹10."),
  upiId: z
    .string()
    .trim()
    .regex(UPI_ID_REGEX, "Enter a valid UPI ID (e.g., name@okicici)."),
});

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await checkRateLimit({
      key: `withdraw:${user.id}`,
      limit: 5,
      windowSec: 600,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid withdrawal request" },
        { status: 400 }
      );
    }

    const grossPaise = BigInt(Math.round(parsed.data.amountRupees * 100));
    if (grossPaise < BigInt(MIN_WITHDRAWAL_PAISE)) {
      return NextResponse.json({ error: "Minimum withdrawal is ₹10." }, { status: 400 });
    }

    const level = getCreatorLevel(user.approvedViewsTotal);
    const isThalaiva = level.name === "Thalaiva";

    let payout = await initiateCreatorWithdrawal({
      userId: user.id,
      upiId: parsed.data.upiId,
      grossPaise,
      isThalaiva,
    });

    if (process.env.PAYMENT_MODE === "live") {
      try {
        const rpx = await dispatchLiveRazorpayXPayout({
          payoutId: payout.id,
          userId: user.id,
          name: user.name,
          upiId: parsed.data.upiId,
          netPaise: Number(payout.netPaise),
        });
        payout = await prisma.payout.update({
          where: { id: payout.id },
          data: {
            razorpayxPayoutId: rpx.razorpayxPayoutId,
            status: rpx.status,
          },
        });
      } catch (err) {
        const reason = (err as Error).message || "RazorpayX payout dispatch failed";
        await reverseFailedWithdrawal(payout.id, reason);
        return NextResponse.json({ error: reason }, { status: 502 });
      }
    }

    if (user.upiId !== parsed.data.upiId) {
      await prisma.user.update({
        where: { id: user.id },
        data: { upiId: parsed.data.upiId },
      });
    }

    const amountDisplay = formatINRFromPaise(payout.grossPaise);
    await emitTickerEvent({
      eventType: "UPI_WITHDRAWAL",
      firstNameOrHandle: user.name,
      actionSummary: `withdrew ${amountDisplay} to UPI`,
      stateName: user.stateName || "India",
      amountPaise: payout.grossPaise,
    });

    return NextResponse.json({ ok: true, payout: serializeBigInts(payout) }, { status: 201 });
  } catch (err) {
    const msg = (err as Error).message || "Withdrawal failed";
    const status = msg.includes("Insufficient") ? 400 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
