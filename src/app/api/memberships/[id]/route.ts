import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  status: z.enum(["ACCEPTED", "REJECTED"]),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid decision" }, { status: 400 });
  }

  const membership = await prisma.campaignMembership.findUnique({
    where: { id },
    include: { campaign: true },
  });
  if (!membership) return NextResponse.json({ error: "Application not found" }, { status: 404 });

  const isBrandOwner =
    user.roles.includes("ADMIN") ||
    user.organizations.some((o) => o.id === membership.campaign.orgId);

  if (!isBrandOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const updated = await prisma.campaignMembership.update({
    where: { id },
    data: {
      status: parsed.data.status,
      reviewedAt: new Date(),
    },
  });

  await prisma.notification.create({
    data: {
      userId: membership.userId,
      title:
        parsed.data.status === "ACCEPTED"
          ? `Accepted into ${membership.campaign.title.split("—")[0].trim()}`
          : "Application update",
      body:
        parsed.data.status === "ACCEPTED"
          ? "You can now access footage links and submit clips."
          : `Your application to ${membership.campaign.title} was declined.`,
      linkUrl: `/campaigns/${membership.campaignId}`,
    },
  });

  return NextResponse.json({ ok: true, membership: serializeBigInts(updated) });
}
