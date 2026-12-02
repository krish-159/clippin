import { NextResponse } from "next/server";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { GST_ON_FEE_PCT } from "@/lib/guardrails";
import { getAccountBalancePaise } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const org = user.organizations[0];
  if (!org) {
    return NextResponse.json({ organization: null, campaigns: [], totals: null });
  }

  const campaigns = await prisma.campaign.findMany({
    where: { orgId: org.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { submissions: true, memberships: true } } },
  });

  const enriched = await Promise.all(
    campaigns.map(async (c) => {
      const escrowRemainingPaise = await getAccountBalancePaise(prisma, "BRAND_ESCROW", c.id);
      const feePaise = Math.round((Number(c.budgetPaise) * c.platformFeePct) / 100);
      const gstPaise = Math.round((feePaise * GST_ON_FEE_PCT) / 100);
      return {
        ...c,
        escrowRemainingPaise: Number(escrowRemainingPaise),
        feePaise,
        gstPaise,
      };
    })
  );

  const refundBalancePaise = await getAccountBalancePaise(
    prisma,
    "CREATOR_AVAILABLE",
    org.ownerId
  );

  return NextResponse.json({
    organization: serializeBigInts(org),
    campaigns: serializeBigInts(enriched),
    refundWalletPaise: Number(refundBalancePaise),
  });
}
