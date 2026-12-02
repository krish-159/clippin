import { evaluateBotScore } from "@/lib/anti-fraud";
import { prisma } from "@/lib/prisma";

export async function runBotScoreEvaluator(submissionId: string) {
  const sub = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      campaign: true,
      snapshots: { orderBy: { istDate: "desc" }, take: 2 },
    },
  });
  if (!sub) return null;

  const latestSnap = sub.snapshots[0];
  const prevSnap = sub.snapshots[1];
  const prevViews = prevSnap?.views ?? 0;
  const deltaViews24h = Math.max(0, sub.latestViews - prevViews);
  const deltaLikes24h = Math.max(0, sub.latestLikes - (prevSnap?.likes ?? 0));

  const [sharedAccountsCount, creatorHistory] = await Promise.all([
    sub.submittedIp
      ? prisma.submission
          .groupBy({
            by: ["userId"],
            where: { submittedIp: sub.submittedIp },
          })
          .then((rows) => rows.length)
      : Promise.resolve(1),
    prisma.submission.findMany({
      where: { userId: sub.userId, id: { not: sub.id }, latestViews: { gt: 0 } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { latestViews: true, latestLikes: true },
    }),
  ]);

  let creatorMedianViews = 20000;
  let creatorAvgLikeRatio = 0.05;
  if (creatorHistory.length >= 3) {
    const sortedViews = creatorHistory.map((h) => h.latestViews).sort((a, b) => a - b);
    creatorMedianViews = sortedViews[Math.floor(sortedViews.length / 2)];
    creatorAvgLikeRatio =
      creatorHistory.reduce(
        (acc, h) => acc + h.latestLikes / Math.max(1, h.latestViews),
        0
      ) / creatorHistory.length;
  }

  const geo = (latestSnap?.audienceGeoJson as { IN?: number } | null) ?? null;

  const evalRes = evaluateBotScore({
    views: sub.latestViews,
    likes: sub.latestLikes,
    comments: sub.latestComments,
    shares: latestSnap?.shares ?? 0,
    saves: latestSnap?.saves ?? 0,
    likesHidden: false,
    prevViews,
    deltaViews24h,
    deltaLikes24h,
    creatorMedianViews,
    creatorAvgLikeRatio,
    spamCommentPct: latestSnap?.spamCommentPct ?? null,
    accountsReached: latestSnap?.accountsReached ?? null,
    avgWatchTimeSec: latestSnap?.avgWatchTimeSec ?? null,
    skipRatePct: latestSnap?.skipRatePct ?? null,
    engagedViews: latestSnap?.engagedViews ?? null,
    stayedToWatchPct: latestSnap?.stayedToWatchPct ?? null,
    feedTrafficPct: latestSnap?.feedTrafficPct ?? null,
    indiaAudiencePct: geo?.IN ?? null,
    sharedDeviceOrIpAccounts: sharedAccountsCount,
  });

  const shouldFlag = evalRes.score >= sub.campaign.botThreshold;

  return prisma.submission.update({
    where: { id: sub.id },
    data: {
      botScore: evalRes.score,
      fraudSignalsJson: evalRes.signals,
      ...(shouldFlag && sub.status !== "REJECTED" ? { status: "FLAGGED_FRAUD" } : {}),
    },
  });
}
