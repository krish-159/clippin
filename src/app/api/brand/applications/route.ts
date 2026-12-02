import { NextResponse } from "next/server";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgIds = user.organizations.map((o) => o.id);
  if (orgIds.length === 0) {
    return NextResponse.json({ applications: [] });
  }

  const applications = await prisma.campaignMembership.findMany({
    where: {
      campaign: { orgId: { in: orgIds } },
    },
    include: {
      campaign: { select: { id: true, title: true, cpmPaise: true } },
      user: {
        select: {
          id: true,
          name: true,
          stateName: true,
          approvedViewsTotal: true,
        },
      },
      socialAccount: {
        select: {
          id: true,
          platform: true,
          handle: true,
          followerCount: true,
          analyticsEnabled: true,
          verifiedAt: true,
        },
      },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ applications: serializeBigInts(applications) });
}
