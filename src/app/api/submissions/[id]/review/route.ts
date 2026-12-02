import { NextRequest, NextResponse } from "next/server";
import { RejectionCode } from "@prisma/client";
import { z } from "zod";
import { assertSameOrigin, getCurrentUser, serializeBigInts } from "@/lib/auth";
import { formatINRFromPaise } from "@/lib/format";
import { REJECTION_REASONS } from "@/lib/guardrails";
import { reserveSubmissionToPending } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";
import { emitTickerEvent, incrLeaderboardViews } from "@/lib/redis";

const schema = z.object({
  action: z.enum(["APPROVE", "REQUEST_PROOF", "FLAG", "REJECT"]),
  rejectionCode: z
    .enum([
      "OFF_BRIEF",
      "MISSING_DISCLOSURE",
      "REUSED_CLIP",
      "MISLEADING_CLAIM",
      "LOW_QUALITY",
      "WRONG_PRODUCT",
      "NON_GENUINE_VIEWS",
    ])
    .optional(),
  rejectionNote: z.string().trim().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!assertSameOrigin(req)) {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid review payload" }, { status: 400 });
    }

    const sub = await prisma.submission.findUnique({
      where: { id },
      include: {
        campaign: true,
        user: true,
      },
    });
    if (!sub) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

    const isAllowed =
      user.roles.includes("ADMIN") ||
      user.organizations.some((o) => o.id === sub.campaign.orgId);

    if (!isAllowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const { action, rejectionCode, rejectionNote } = parsed.data;

    if (action === "REJECT") {
      if (!rejectionCode || !REJECTION_REASONS[rejectionCode]) {
        return NextResponse.json(
          { error: "Select one of the 7 standardized rejection codes." },
          { status: 400 }
        );
      }
      if (!rejectionNote || rejectionNote.length < 5) {
        return NextResponse.json(
          { error: "Provide a concise 1-sentence note citing the violated brief rule." },
          { status: 400 }
        );
      }

      const updated = await prisma.submission.update({
        where: { id: sub.id },
        data: {
          status: "REJECTED",
          rejectionCode: rejectionCode as RejectionCode,
          rejectionNote,
        },
      });

      await prisma.notification.create({
        data: {
          userId: sub.userId,
          title: "Clip rejected",
          body: `${REJECTION_REASONS[rejectionCode].label}: ${rejectionNote}`,
          linkUrl: "/submissions",
        },
      });

      return NextResponse.json({ ok: true, submission: serializeBigInts(updated) });
    }

    if (action === "FLAG") {
      const updated = await prisma.submission.update({
        where: { id: sub.id },
        data: { status: "FLAGGED_FRAUD" },
      });
      return NextResponse.json({ ok: true, submission: serializeBigInts(updated) });
    }

    if (action === "REQUEST_PROOF") {
      const updated = await prisma.submission.update({
        where: { id: sub.id },
        data: {
          status: "FLAGGED_FRAUD",
          proofRequestedAt: new Date(),
        },
      });
      await prisma.notification.create({
        data: {
          userId: sub.userId,
          title: "48h Analytics Screen Recording Requested",
          body: "Upload an unedited analytics recording on your Submissions page to resume settlement.",
          linkUrl: "/submissions",
        },
      });
      return NextResponse.json({ ok: true, submission: serializeBigInts(updated) });
    }

    // APPROVE — idempotent guard against double-approval inflation
    if (sub.status === "APPROVED") {
      return NextResponse.json(
        { error: "Submission is already approved." },
        { status: 409 }
      );
    }

    const eligibleViews = sub.latestViews >= sub.campaign.minViews ? sub.latestViews : 0;
    const computedEarned = BigInt(
      Math.min(
        Number(sub.campaign.capPaise),
        Math.floor((eligibleViews / 1000) * Number(sub.campaign.cpmPaise))
      )
    );

    const updated = await prisma.submission.update({
      where: { id: sub.id },
      data: {
        status: "APPROVED",
        approvedAt: sub.approvedAt ?? new Date(),
        earnedPaise: computedEarned > sub.earnedPaise ? computedEarned : sub.earnedPaise,
      },
    });

    // Reserve earned amount from BRAND_ESCROW -> CREATOR_PENDING (rolling 7d+3d hold)
    const unreserved = updated.earnedPaise - updated.settledPaise;
    if (unreserved > 0n) {
      await reserveSubmissionToPending({
        submissionId: sub.id,
        campaignId: sub.campaignId,
        userId: sub.userId,
        deltaPaise: unreserved,
        reserveKey: "initial_approve",
      });
    }

    await prisma.user.update({
      where: { id: sub.userId },
      data: { approvedViewsTotal: { increment: BigInt(sub.latestViews) } },
    });
    await incrLeaderboardViews(sub.userId, sub.latestViews);

    const amtLabel = formatINRFromPaise(updated.earnedPaise);
    await emitTickerEvent({
      eventType: "CLIP_APPROVED",
      firstNameOrHandle: sub.user.name,
      actionSummary: `'s clip approved · ${amtLabel} queued`,
      stateName: sub.user.stateName || "India",
      amountPaise: updated.earnedPaise,
      campaignId: sub.campaignId,
    });

    await prisma.notification.create({
      data: {
        userId: sub.userId,
        title: "Clip approved (3-day hold active)",
        body: `${amtLabel} queued from ${sub.campaign.title.split("—")[0].trim()} and will settle to Available after the rolling hold.`,
        linkUrl: "/wallet",
      },
    });

    return NextResponse.json({ ok: true, submission: serializeBigInts(updated) });
  } catch (err) {
    console.error("PATCH /api/submissions/[id]/review error:", err);
    return NextResponse.json({ error: "Review action failed" }, { status: 500 });
  }
}
