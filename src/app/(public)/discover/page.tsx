import { CampaignStatus, SubmissionStatus } from "@prisma/client";
import { serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DiscoverCampaignExt, DiscoverClient } from "@/components/discover-client";
import { TickerItem } from "@/components/live-ticker";

export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  const [campaigns, topSubmissions, recentEvents] = await Promise.all([
    prisma.campaign.findMany({
      where: { status: CampaignStatus.LIVE, accessMode: { not: "PRIVATE" } },
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      include: {
        org: { select: { name: true, isVerified: true, category: true } },
        _count: { select: { memberships: true, submissions: true } },
      },
    }),
    prisma.submission.findMany({
      where: { status: SubmissionStatus.APPROVED },
      orderBy: { latestViews: "desc" },
      take: 6,
      include: {
        campaign: { select: { id: true, title: true } },
        user: { select: { name: true } },
        socialAccount: { select: { handle: true } },
      },
    }),
    prisma.activityEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ]);

  const serializedCampaigns = serializeBigInts(campaigns) as unknown as DiscoverCampaignExt[];
  const serializedTopClips = topSubmissions.map((s) => ({
    id: s.id,
    title: s.campaign.title.split("—")[0].trim(),
    creatorName: s.user.name,
    handle: s.socialAccount.handle,
    views: s.latestViews,
    earnedPaise: Number(s.earnedPaise),
    platform: s.platform,
    campaignId: s.campaignId,
  }));
  const serializedEvents: TickerItem[] = recentEvents.map((r) => ({
    id: r.id,
    eventType: r.eventType,
    publicLabel: r.publicLabel,
    stateName: r.stateName,
    amountPaise: r.amountPaise !== null ? Number(r.amountPaise) : null,
    campaignId: r.campaignId,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <DiscoverClient
      initialCampaigns={serializedCampaigns}
      topClips={serializedTopClips}
      initialTicker={serializedEvents}
    />
  );
}
