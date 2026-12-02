import { getIstDateString } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { incrLeaderboardViews } from "@/lib/redis";
import { runBotScoreEvaluator } from "./bot-score-evaluator";

export async function runNightlyViewSync() {
  const istDate = getIstDateString();
  const windowCutoff = new Date(Date.now() - 30 * 86400 * 1000);

  const activeSubmissions = await prisma.submission.findMany({
    where: {
      status: "APPROVED",
      postedAt: { gte: windowCutoff },
      campaign: { status: "LIVE" },
    },
    include: { campaign: true },
  });

  for (const sub of activeSubmissions) {
    // In mock mode, simulate organic growth; in live mode fetch IG Graph / YT Data API
    const simulatedDelta =
      process.env.SOCIAL_API_MODE === "live"
        ? 0
        : Math.floor(800 + Math.random() * 4500);
    const nextViews = sub.latestViews + simulatedDelta;
    const nextLikes = sub.latestLikes + Math.round(simulatedDelta * 0.055);
    const nextComments = sub.latestComments + Math.round(simulatedDelta * 0.002);

    const eligibleViews = nextViews >= sub.campaign.minViews ? nextViews : 0;
    const computedEarned = BigInt(
      Math.min(
        Number(sub.campaign.capPaise),
        Math.floor((eligibleViews / 1000) * Number(sub.campaign.cpmPaise))
      )
    );

    await prisma.viewSnapshot.upsert({
      where: { submissionId_istDate: { submissionId: sub.id, istDate } },
      create: {
        submissionId: sub.id,
        istDate,
        views: nextViews,
        likes: nextLikes,
        comments: nextComments,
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
        earnedPaise: computedEarned > sub.earnedPaise ? computedEarned : sub.earnedPaise,
      },
    });

    if (simulatedDelta > 0) {
      await prisma.user.update({
        where: { id: sub.userId },
        data: { approvedViewsTotal: { increment: BigInt(simulatedDelta) } },
      });
      await incrLeaderboardViews(sub.userId, simulatedDelta);
    }

    await runBotScoreEvaluator(sub.id);
  }

  return { synced: activeSubmissions.length, istDate };
}
