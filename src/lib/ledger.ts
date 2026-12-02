import crypto from "crypto";
import { LedgerAccountType, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { calculateWithdrawalBreakdown, MIN_WITHDRAWAL_PAISE } from "./guardrails";

export interface LedgerLeg {
  accountType: LedgerAccountType;
  ownerId: string;
  deltaPaise: bigint;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Pure validator ensuring double-entry ledger entries balance to exactly 0n paise.
 */
export function assertBalancedLegs(legs: LedgerLeg[]): void {
  if (legs.length < 2) {
    throw new Error("A balanced ledger transaction requires at least 2 entries.");
  }
  let sum = 0n;
  for (const leg of legs) {
    if (leg.deltaPaise === 0n) {
      throw new Error("Ledger leg deltaPaise cannot be 0.");
    }
    sum += leg.deltaPaise;
  }
  if (sum !== 0n) {
    throw new Error(`Unbalanced ledger transaction: sum=${sum.toString()} (expected 0).`);
  }
}

/**
 * Atomically posts a balanced set of LedgerEntry rows (sum of deltaPaise === 0).
 * Idempotent on txGroupId: if entries already exist, returns cleanly.
 */
export async function postBalancedLedgerTx(
  tx: Prisma.TransactionClient | PrismaClient,
  txGroupId: string,
  legs: LedgerLeg[]
) {
  assertBalancedLegs(legs);

  const existing = await tx.ledgerEntry.findFirst({
    where: { txGroupId },
    select: { id: true },
  });
  if (existing) {
    return { skipped: true, txGroupId };
  }

  await tx.ledgerEntry.createMany({
    data: legs.map((leg, idx) => ({
      txGroupId,
      accountType: leg.accountType,
      ownerId: leg.ownerId,
      deltaPaise: leg.deltaPaise,
      idempotencyKey: `${txGroupId}:${idx}:${leg.accountType}:${leg.ownerId}`,
      metadataJson: leg.metadata ?? undefined,
    })),
  });

  return { skipped: false, txGroupId };
}

export async function getAccountBalancePaise(
  tx: Prisma.TransactionClient | PrismaClient,
  accountType: LedgerAccountType,
  ownerId: string
): Promise<bigint> {
  const agg = await tx.ledgerEntry.aggregate({
    where: { accountType, ownerId },
    _sum: { deltaPaise: true },
  });
  return agg._sum.deltaPaise ?? 0n;
}

/**
 * Computes Creator wallet breakdown:
 * - queuedPaise: earned on approved clips in active 7d+3d hold (CREATOR_PENDING)
 * - arrivingPaise: payouts currently QUEUED / PROCESSING
 * - availablePaise: CREATOR_AVAILABLE ledger balance
 * - receivedPaise: total completed net payouts
 */
export async function getCreatorWalletSummary(userId: string) {
  const [availablePaise, pendingLedgerPaise, clearingPaise, payouts, entries] =
    await Promise.all([
      getAccountBalancePaise(prisma, "CREATOR_AVAILABLE", userId),
      getAccountBalancePaise(prisma, "CREATOR_PENDING", userId),
      getAccountBalancePaise(prisma, "WITHDRAWAL_CLEARING", userId),
      prisma.payout.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.ledgerEntry.findMany({
        where: { ownerId: userId },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

  let arrivingPaise = 0n;
  let receivedPaise = 0n;
  for (const p of payouts) {
    if (p.status === "QUEUED" || p.status === "PROCESSING") {
      arrivingPaise += p.netPaise;
    } else if (p.status === "COMPLETED") {
      receivedPaise += p.netPaise;
    }
  }

  const activeSubs = await prisma.submission.findMany({
    where: { userId, status: "APPROVED" },
    select: { earnedPaise: true, settledPaise: true },
  });
  let unbookedEarnedPaise = 0n;
  for (const s of activeSubs) {
    const rem = s.earnedPaise - s.settledPaise;
    if (rem > 0n) unbookedEarnedPaise += rem;
  }

  const queuedPaise = pendingLedgerPaise > 0n ? pendingLedgerPaise : unbookedEarnedPaise;

  return {
    queuedPaise,
    arrivingPaise,
    availablePaise,
    receivedPaise,
    clearingPaise,
    payouts,
    entries,
  };
}

/**
 * Credits BRAND_ESCROW and PLATFORM_FEE when a Razorpay payment is captured.
 */
export async function recordCampaignEscrowFunding(params: {
  campaignId: string;
  budgetPaise: bigint;
  platformFeePaise: bigint;
  gstOnFeePaise: bigint;
  paymentId: string;
}) {
  const totalPaid = params.budgetPaise + params.platformFeePaise + params.gstOnFeePaise;
  const txGroupId = `escrow_fund_${params.campaignId}`;

  return prisma.$transaction(async (tx) => {
    const res = await postBalancedLedgerTx(tx, txGroupId, [
      {
        accountType: "WITHDRAWAL_CLEARING",
        ownerId: "RAZORPAY_INFLOW",
        deltaPaise: -totalPaid,
        metadata: { campaignId: params.campaignId, paymentId: params.paymentId },
      },
      {
        accountType: "BRAND_ESCROW",
        ownerId: params.campaignId,
        deltaPaise: params.budgetPaise,
        metadata: { type: "CAMPAIGN_ESCROW_CREDIT", paymentId: params.paymentId },
      },
      {
        accountType: "PLATFORM_FEE",
        ownerId: "PLATFORM",
        deltaPaise: params.platformFeePaise + params.gstOnFeePaise,
        metadata: {
          platformFeePaise: params.platformFeePaise.toString(),
          gstOnFeePaise: params.gstOnFeePaise.toString(),
        },
      },
    ]);

    await tx.campaign.update({
      where: { id: params.campaignId },
      data: { status: "LIVE" },
    });

    return res;
  });
}

/**
 * Reserves approved clip earnings from BRAND_ESCROW -> CREATOR_PENDING (7-day earning + 3-day hold).
 */
export async function reserveSubmissionToPending(params: {
  submissionId: string;
  campaignId: string;
  userId: string;
  deltaPaise: bigint;
  reserveKey: string;
}) {
  if (params.deltaPaise <= 0n) return { skipped: true };

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${params.campaignId} FOR UPDATE`;

    const escrowBalance = await getAccountBalancePaise(tx, "BRAND_ESCROW", params.campaignId);
    const reservable = escrowBalance >= params.deltaPaise ? params.deltaPaise : escrowBalance;
    if (reservable <= 0n) return { skipped: true };

    const txGroupId = `reserve_${params.submissionId}_${params.reserveKey}`;
    const res = await postBalancedLedgerTx(tx, txGroupId, [
      {
        accountType: "BRAND_ESCROW",
        ownerId: params.campaignId,
        deltaPaise: -reservable,
        metadata: { submissionId: params.submissionId, reserveKey: params.reserveKey },
      },
      {
        accountType: "CREATOR_PENDING",
        ownerId: params.userId,
        deltaPaise: reservable,
        metadata: { submissionId: params.submissionId, reserveKey: params.reserveKey },
      },
    ]);

    if (!res.skipped) {
      await tx.campaign.update({
        where: { id: params.campaignId },
        data: { spentPaise: { increment: reservable } },
      });
    }

    return { skipped: res.skipped, reservedPaise: reservable };
  });
}

/**
 * Releases matured CREATOR_PENDING earnings (or remaining BRAND_ESCROW if unreserved) -> CREATOR_AVAILABLE.
 */
export async function releasePendingToAvailable(params: {
  submissionId: string;
  campaignId: string;
  userId: string;
  amountPaise: bigint;
  roundKey: string;
}) {
  if (params.amountPaise <= 0n) return { skipped: true };

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${params.userId} FOR UPDATE`;

    const pendingBal = await getAccountBalancePaise(tx, "CREATOR_PENDING", params.userId);
    const fromPending = pendingBal >= params.amountPaise ? params.amountPaise : pendingBal;
    const remainder = params.amountPaise - fromPending;

    const legs: LedgerLeg[] = [];
    let totalSettled = fromPending;

    if (fromPending > 0n) {
      legs.push({
        accountType: "CREATOR_PENDING",
        ownerId: params.userId,
        deltaPaise: -fromPending,
        metadata: { submissionId: params.submissionId, roundKey: params.roundKey },
      });
    }

    if (remainder > 0n) {
      const escrowBal = await getAccountBalancePaise(tx, "BRAND_ESCROW", params.campaignId);
      const fromEscrow = escrowBal >= remainder ? remainder : escrowBal;
      if (fromEscrow > 0n) {
        legs.push({
          accountType: "BRAND_ESCROW",
          ownerId: params.campaignId,
          deltaPaise: -fromEscrow,
          metadata: { submissionId: params.submissionId, roundKey: params.roundKey },
        });
        totalSettled += fromEscrow;
        await tx.campaign.update({
          where: { id: params.campaignId },
          data: { spentPaise: { increment: fromEscrow } },
        });
      }
    }

    if (totalSettled <= 0n) return { skipped: true };

    legs.push({
      accountType: "CREATOR_AVAILABLE",
      ownerId: params.userId,
      deltaPaise: totalSettled,
      metadata: { submissionId: params.submissionId, roundKey: params.roundKey },
    });

    const txGroupId = `settle_${params.submissionId}_${params.roundKey}`;
    const res = await postBalancedLedgerTx(tx, txGroupId, legs);

    if (!res.skipped) {
      await tx.submission.update({
        where: { id: params.submissionId },
        data: { settledPaise: { increment: totalSettled } },
      });
      await tx.user.update({
        where: { id: params.userId },
        data: { lifetimeEarnedPaise: { increment: totalSettled } },
      });
    }

    return { skipped: res.skipped, settledPaise: totalSettled };
  });
}

/**
 * Forfeits unsettled pending earnings on confirmed fraud back to BRAND_ESCROW.
 */
export async function forfeitPendingSubmissionEarnings(submissionId: string) {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.submission.findUnique({ where: { id: submissionId } });
    if (!sub) return null;

    const unsettled = sub.earnedPaise - sub.settledPaise;
    if (unsettled > 0n) {
      const pendingBal = await getAccountBalancePaise(tx, "CREATOR_PENDING", sub.userId);
      const reversible = pendingBal >= unsettled ? unsettled : pendingBal;
      if (reversible > 0n) {
        await postBalancedLedgerTx(tx, `forfeit_${sub.id}`, [
          {
            accountType: "CREATOR_PENDING",
            ownerId: sub.userId,
            deltaPaise: -reversible,
            metadata: { submissionId: sub.id, reason: "CONFIRMED_FRAUD" },
          },
          {
            accountType: "BRAND_ESCROW",
            ownerId: sub.campaignId,
            deltaPaise: reversible,
            metadata: { submissionId: sub.id, reason: "CONFIRMED_FRAUD_REFUND" },
          },
        ]);
        await tx.campaign.update({
          where: { id: sub.campaignId },
          data: { spentPaise: { decrement: reversible } },
        });
      }
    }

    return tx.submission.update({
      where: { id: sub.id },
      data: {
        status: "REJECTED",
        rejectionCode: "NON_GENUINE_VIEWS",
        rejectionNote: "Confirmed non-genuine views after Trust & Safety fraud audit.",
        earnedPaise: sub.settledPaise,
      },
    });
  });
}

/**
 * Atomically debits CREATOR_AVAILABLE -> WITHDRAWAL_CLEARING + PLATFORM_FEE
 * and creates a Payout record.
 */
export async function initiateCreatorWithdrawal(params: {
  userId: string;
  upiId: string;
  grossPaise: bigint;
  isThalaiva?: boolean;
}) {
  if (params.grossPaise < BigInt(MIN_WITHDRAWAL_PAISE)) {
    throw new Error("Minimum withdrawal amount is ₹10.");
  }

  const breakdown = calculateWithdrawalBreakdown(
    Number(params.grossPaise),
    params.isThalaiva ?? false
  );
  const feePaise = BigInt(breakdown.feePaise);
  const netPaise = BigInt(breakdown.netPaise);
  const payoutId = `po_${crypto.randomBytes(8).toString("hex")}`;
  const txGroupId = `withdraw_${payoutId}`;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${params.userId} FOR UPDATE`;

    const available = await getAccountBalancePaise(tx, "CREATOR_AVAILABLE", params.userId);
    if (available < params.grossPaise) {
      throw new Error("Insufficient available wallet balance.");
    }

    const legs: LedgerLeg[] = [
      {
        accountType: "CREATOR_AVAILABLE",
        ownerId: params.userId,
        deltaPaise: -params.grossPaise,
        metadata: { payoutId, upiId: params.upiId },
      },
      {
        accountType: "WITHDRAWAL_CLEARING",
        ownerId: params.userId,
        deltaPaise: netPaise,
        metadata: { payoutId, upiId: params.upiId },
      },
    ];

    if (feePaise > 0n) {
      legs.push({
        accountType: "PLATFORM_FEE",
        ownerId: "PLATFORM",
        deltaPaise: feePaise,
        metadata: { payoutId, feePct: breakdown.feePct },
      });
    }

    await postBalancedLedgerTx(tx, txGroupId, legs);

    return tx.payout.create({
      data: {
        userId: params.userId,
        upiId: params.upiId,
        grossPaise: params.grossPaise,
        feePaise,
        netPaise,
        razorpayxPayoutId: process.env.PAYMENT_MODE === "live" ? null : `rpx_${payoutId}`,
        status: process.env.PAYMENT_MODE === "live" ? "QUEUED" : "COMPLETED",
      },
    });
  });
}

/**
 * Reverses a failed RazorpayX payout back to CREATOR_AVAILABLE atomically.
 */
export async function reverseFailedWithdrawal(payoutId: string, failureReason: string) {
  return prisma.$transaction(async (tx) => {
    const payout = await tx.payout.findUnique({ where: { id: payoutId } });
    if (!payout || payout.status === "REVERSED") return null;

    const txGroupId = `reverse_withdraw_${payout.id}`;
    const legs: LedgerLeg[] = [
      {
        accountType: "WITHDRAWAL_CLEARING",
        ownerId: payout.userId,
        deltaPaise: -payout.netPaise,
        metadata: { payoutId: payout.id, reason: failureReason },
      },
      {
        accountType: "CREATOR_AVAILABLE",
        ownerId: payout.userId,
        deltaPaise: payout.grossPaise,
        metadata: { payoutId: payout.id, reason: failureReason },
      },
    ];
    if (payout.feePaise > 0n) {
      legs.push({
        accountType: "PLATFORM_FEE",
        ownerId: "PLATFORM",
        deltaPaise: -payout.feePaise,
        metadata: { payoutId: payout.id, reason: failureReason },
      });
    }

    await postBalancedLedgerTx(tx, txGroupId, legs);

    return tx.payout.update({
      where: { id: payout.id },
      data: { status: "REVERSED", failureReason },
    });
  });
}
