import { getIstDateString } from "@/lib/format";
import { releasePendingToAvailable } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";
import { incrLeaderboardRupees } from "@/lib/redis";

/**
 * Rolling 10-day settlement round processor (7 days earning + 3-day hold).
 * Releases matured CREATOR_PENDING earnings into CREATOR_AVAILABLE.
 */
export async function runSettlementRoundProcessor() {
  const holdCutoff = new Date(Date.now() - 3 * 86400 * 1000);
  const roundKey = `round_${getIstDateString()}`;

  const eligibleSubs = await prisma.submission.findMany({
    where: {
      status: "APPROVED",
      approvedAt: { lte: holdCutoff },
    },
  });

  let settledCount = 0;
  for (const sub of eligibleSubs) {
    const delta = sub.earnedPaise - sub.settledPaise;
    if (delta <= 0n) continue;

    const res = await releasePendingToAvailable({
      submissionId: sub.id,
      campaignId: sub.campaignId,
      userId: sub.userId,
      amountPaise: delta,
      roundKey,
    });

    if (!res.skipped && "settledPaise" in res && res.settledPaise) {
      settledCount++;
      await incrLeaderboardRupees(sub.userId, Number(res.settledPaise));
    }
  }

  return { settledCount, roundKey };
}
