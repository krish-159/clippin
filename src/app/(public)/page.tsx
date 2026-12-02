import { CampaignStatus } from "@prisma/client";
import { serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LandingClient } from "@/components/landing-client";
import { CampaignCardData } from "@/components/campaign-card";
import { TickerItem } from "@/components/live-ticker";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [campaigns, recentEvents] = await Promise.all([
    prisma.campaign.findMany({
      where: { status: CampaignStatus.LIVE, accessMode: { not: "PRIVATE" } },
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      take: 6,
      include: {
        org: { select: { name: true, isVerified: true, category: true } },
        _count: { select: { memberships: true, submissions: true } },
      },
    }),
    prisma.activityEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
  ]);

  const serializedCampaigns = serializeBigInts(campaigns) as unknown as CampaignCardData[];
  const serializedEvents: TickerItem[] = recentEvents.map((r) => ({
    id: r.id,
    eventType: r.eventType,
    publicLabel: r.publicLabel,
    stateName: r.stateName,
    amountPaise: r.amountPaise !== null ? Number(r.amountPaise) : null,
    campaignId: r.campaignId,
    createdAt: r.createdAt.toISOString(),
  }));

  return <LandingClient campaigns={serializedCampaigns} initialTicker={serializedEvents} />;
}
