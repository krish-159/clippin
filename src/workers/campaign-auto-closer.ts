import { getAccountBalancePaise, postBalancedLedgerTx } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";

export async function runCampaignAutoCloser() {
  const now = new Date();
  const candidates = await prisma.campaign.findMany({
    where: { status: "LIVE" },
    include: { org: true },
  });

  let closedCount = 0;
  for (const c of candidates) {
    const expired = c.endsAt <= now;
    const exhausted = c.spentPaise >= c.budgetPaise;
    if (!expired && !exhausted) continue;

    await prisma.$transaction(async (tx) => {
      const unspent = await getAccountBalancePaise(tx, "BRAND_ESCROW", c.id);
      if (unspent > 0n) {
        await postBalancedLedgerTx(tx, `close_refund_${c.id}`, [
          {
            accountType: "BRAND_ESCROW",
            ownerId: c.id,
            deltaPaise: -unspent,
            metadata: { reason: expired ? "EXPIRED" : "BUDGET_EXHAUSTED" },
          },
          {
            accountType: "CREATOR_AVAILABLE",
            ownerId: c.org.ownerId,
            deltaPaise: unspent,
            metadata: { campaignId: c.id, type: "BRAND_ESCROW_REFUND" },
          },
        ]);
      }
      await tx.campaign.update({
        where: { id: c.id },
        data: { status: "COMPLETED" },
      });
    });

    closedCount++;
  }

  return { closedCount };
}
