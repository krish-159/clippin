import { notFound } from "next/navigation";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CampaignDetailClient } from "@/components/campaign-detail-client";
import { TickerItem } from "@/components/live-ticker";

export const dynamic = "force-dynamic";

export default async function CampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invite?: string }>;
}) {
  const { id } = await params;
  const { invite } = await searchParams;
  const user = await getCurrentUser();

  const [campaign, recentEvents] = await Promise.all([
    prisma.campaign.findUnique({
      where: { id },
      include: {
        org: true,
        _count: { select: { memberships: true, submissions: true } },
      },
    }),
    prisma.activityEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ]);

  if (!campaign) notFound();

  const membership = user
    ? await prisma.campaignMembership.findUnique({
        where: { campaignId_userId: { campaignId: id, userId: user.id } },
      })
    : null;

  const isOwner = user ? user.organizations.some((o) => o.id === campaign.orgId) : false;

  if (
    campaign.accessMode === "PRIVATE" &&
    !isOwner &&
    !membership &&
    invite !== campaign.inviteToken
  ) {
    notFound();
  }

  const unlocked = isOwner || membership?.status === "ACCEPTED";

  const sanitizedCampaign = {
    ...campaign,
    referenceLinksJson: unlocked ? campaign.referenceLinksJson : [],
    promoCode: unlocked ? campaign.promoCode : null,
    trackingUrl: unlocked ? campaign.trackingUrl : null,
  };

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
    <CampaignDetailClient
      campaignId={id}
      inviteToken={invite}
      initialData={serializeBigInts({
        campaign: sanitizedCampaign,
        membership,
        unlocked,
      }) as never}
      initialTicker={serializedEvents}
    />
  );
}
