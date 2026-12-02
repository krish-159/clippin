import { getIstDateString } from "@/lib/format";
import { reserveSubmissionToPending } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";
import { incrLeaderboardViews } from "@/lib/redis";
import { fetchPostMetricsLive } from "@/lib/social-api";
import { runBotScoreEvaluator } from "./bot-score-evaluator";

/**
 * Runs PostgreSQL window query (Section 9.3) to catch 24h step-block spikes and platform view-purge drops.
 */
export async function detectSnapshotAnomalies(istDate: string) {
  return prisma.$queryRaw<
    Array<{
      submissionId: string;
      delta_views: number;
      delta_likes: number;
      anomaly_flag: string | null;
    }>
  >`
    WITH ranked AS (
      SELECT
        vs."submissionId",
        vs."istDate",
        vs.views,
        vs.likes,
        LAG(vs.views) OVER (PARTITION BY vs."submissionId" ORDER BY vs."istDate") AS prev_views,
        LAG(vs.likes) OVER (PARTITION BY vs."submissionId" ORDER BY vs."istDate") AS prev_likes
      FROM "ViewSnapshot" vs
    )
    SELECT
      "submissionId",
      (views - COALESCE(prev_views, 0))::int AS delta_views,
      (likes - COALESCE(prev_likes, 0))::int AS delta_likes,
      CASE
        WHEN prev_views >= 1000 AND views < prev_views * 0.97 THEN 'VIEW_PURGE_DROP'
        WHEN (views - COALESCE(prev_views, 0)) >= 20000
             AND (likes - COALESCE(prev_likes, 0))::float / GREATEST(1, views - COALESCE(prev_views, 0)) < 0.003
          THEN 'STEP_BLOCK_SPIKE'
        ELSE NULL
      END AS anomaly_flag
    FROM ranked
    WHERE "istDate" = ${istDate}
      AND (
        (prev_views >= 1000 AND views < prev_views * 0.97)
        OR ((views - COALESCE(prev_views, 0)) >= 20000
            AND (likes - COALESCE(prev_likes, 0))::float / GREATEST(1, views - COALESCE(prev_views, 0)) < 0.003)
      );
  `;
}

export async function runNightlyViewSync() {
  const istDate = getIstDateString();
  const windowCutoff = new Date(Date.now() - 30 * 86400 * 1000);

  const activeSubmissions = await prisma.submission.findMany({
    where: {
      status: "APPROVED",
      postedAt: { gte: windowCutoff },
      campaign: { status: "LIVE" },
    },
    include: { campaign: true, socialAccount: true },
  });

  for (const sub of activeSubmissions) {
    const liveMetrics = await fetchPostMetricsLive({
      platform: sub.platform,
      canonicalPostId: sub.canonicalPostId,
      oauthTokenEnc: sub.socialAccount.oauthTokenEnc,
    });

    const simulatedDelta =
      process.env.SOCIAL_API_MODE === "live"
        ? 0
        : Math.floor(800 + Math.random() * 4500);

    const nextViews = liveMetrics ? liveMetrics.views : sub.latestViews + simulatedDelta;
    const nextLikes = liveMetrics
      ? liveMetrics.likes
      : sub.latestLikes + Math.round(simulatedDelta * 0.055);
    const nextComments = liveMetrics
      ? liveMetrics.comments
      : sub.latestComments + Math.round(simulatedDelta * 0.002);
    const deltaViews = Math.max(0, nextViews - sub.latestViews);

    const eligibleViews = nextViews >= sub.campaign.minViews ? nextViews : 0;
    const computedEarned = BigInt(
      Math.min(
        Number(sub.campaign.capPaise),
        Math.floor((eligibleViews / 1000) * Number(sub.campaign.cpmPaise))
      )
    );

    const nextEarned = computedEarned > sub.earnedPaise ? computedEarned : sub.earnedPaise;
    const newlyEarnedDelta = nextEarned - sub.earnedPaise;

    await prisma.viewSnapshot.upsert({
      where: { submissionId_istDate: { submissionId: sub.id, istDate } },
      create: {
        submissionId: sub.id,
        istDate,
        views: nextViews,
        likes: nextLikes,
        comments: nextComments,
        shares: liveMetrics?.shares ?? 0,
        saves: liveMetrics?.saves ?? 0,
        accountsReached: liveMetrics?.accountsReached ?? null,
        avgWatchTimeSec: liveMetrics?.avgWatchTimeSec ?? null,
      },
      update: {
        views: nextViews,
        likes: nextLikes,
        comments: nextComments,
      },
    });

    await prisma.submission.update({
      where: { id: sub.id },
      data: {
        latestViews: nextViews,
        latestLikes: nextLikes,
        latestComments: nextComments,
        earnedPaise: nextEarned,
      },
    });

    if (newlyEarnedDelta > 0n) {
      await reserveSubmissionToPending({
        submissionId: sub.id,
        campaignId: sub.campaignId,
        userId: sub.userId,
        deltaPaise: newlyEarnedDelta,
        reserveKey: `sync_${istDate}`,
      });
    }

    if (deltaViews > 0) {
      await prisma.user.update({
        where: { id: sub.userId },
        data: { approvedViewsTotal: { increment: BigInt(deltaViews) } },
      });
      await incrLeaderboardViews(sub.userId, deltaViews);
    }

    await runBotScoreEvaluator(sub.id);
  }

  const anomalies = await detectSnapshotAnomalies(istDate);
  for (const a of anomalies) {
    await prisma.submission.update({
      where: { id: a.submissionId },
      data: { status: "FLAGGED_FRAUD" },
    });
  }

  return { synced: activeSubmissions.length, anomalies: anomalies.length, istDate };
}
