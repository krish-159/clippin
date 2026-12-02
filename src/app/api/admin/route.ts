import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, getCurrentUser, serializeBigInts } from "@/lib/auth";
import { forfeitPendingSubmissionEarnings } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";

const patchSchema = z.object({
  action: z.enum([
    "VERIFY_ORG",
    "REJECT_ORG_VERIFY",
    "DISMISS_FLAG",
    "CONFIRM_FRAUD",
    "TOGGLE_BAN",
  ]),
  targetId: z.string().min(1),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }

  const [pendingOrgs, flaggedSubmissions, users] = await Promise.all([
    prisma.organization.findMany({
      where: { verificationRequested: true, isVerified: false },
      include: { owner: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.submission.findMany({
      where: { status: "FLAGGED_FRAUD" },
      include: {
        campaign: { select: { id: true, title: true, cpmPaise: true } },
        user: { select: { id: true, name: true, stateName: true } },
        socialAccount: { select: { handle: true, platform: true } },
      },
      orderBy: { botScore: "desc" },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        name: true,
        email: true,
        phoneE164: true,
        stateName: true,
        isBanned: true,
        roles: true,
        approvedViewsTotal: true,
      },
    }),
  ]);

  return NextResponse.json({
    pendingOrgs: serializeBigInts(pendingOrgs),
    flaggedSubmissions: serializeBigInts(flaggedSubmissions),
    users: serializeBigInts(users),
  });
}

export async function PATCH(req: NextRequest) {
  if (!assertSameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid admin action" }, { status: 400 });
  }

  const { action, targetId } = parsed.data;

  if (action === "VERIFY_ORG") {
    const org = await prisma.organization.update({
      where: { id: targetId },
      data: { isVerified: true, verificationRequested: false },
    });
    return NextResponse.json({ ok: true, org: serializeBigInts(org) });
  }

  if (action === "REJECT_ORG_VERIFY") {
    const org = await prisma.organization.update({
      where: { id: targetId },
      data: { verificationRequested: false },
    });
    return NextResponse.json({ ok: true, org: serializeBigInts(org) });
  }

  if (action === "DISMISS_FLAG") {
    const sub = await prisma.submission.update({
      where: { id: targetId },
      data: {
        status: "APPROVED",
        approvedAt: new Date(),
      },
    });
    await prisma.notification.create({
      data: {
        userId: sub.userId,
        title: "Fraud flag cleared",
        body: "Trust & Safety verified your clip analytics. Settlement will proceed normally.",
        linkUrl: "/submissions",
      },
    });
    return NextResponse.json({ ok: true, submission: serializeBigInts(sub) });
  }

  if (action === "CONFIRM_FRAUD") {
    const updated = await forfeitPendingSubmissionEarnings(targetId);
    return NextResponse.json({ ok: true, submission: serializeBigInts(updated) });
  }

  if (action === "TOGGLE_BAN") {
    const targetUser = await prisma.user.findUnique({ where: { id: targetId } });
    if (!targetUser) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (targetUser.id === user.id) {
      return NextResponse.json({ error: "Cannot ban your own admin account." }, { status: 400 });
    }
    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { isBanned: !targetUser.isBanned },
    });
    return NextResponse.json({ ok: true, user: serializeBigInts(updated) });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
