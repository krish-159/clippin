import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { sanitizePostBody } from "@/lib/guardrails";
import { prisma } from "@/lib/prisma";

const createPostSchema = z.object({
  postType: z.enum(["TEXT", "POLL"]).default("TEXT"),
  body: z.string().trim().min(3).max(600),
  pollOptions: z.array(z.string().trim().min(1).max(100)).min(2).max(4).optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();

    const [posts, liveCampaigns, unjoinedCount] = await Promise.all([
      prisma.feedPost.findMany({
        where: { moderationStatus: "APPROVED" },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          author: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              stateName: true,
              approvedViewsTotal: true,
            },
          },
          votes: {
            select: { optionId: true, userId: true },
          },
          replies: {
            orderBy: { createdAt: "asc" },
            include: {
              author: {
                select: { id: true, name: true, approvedViewsTotal: true },
              },
            },
          },
        },
      }),
      prisma.campaign.findMany({
        where: { status: "LIVE", accessMode: { not: "PRIVATE" } },
        orderBy: { createdAt: "desc" },
        take: 4,
        include: {
          org: { select: { name: true, isVerified: true, category: true } },
        },
      }),
      user
        ? prisma.campaign.count({
            where: {
              status: "LIVE",
              accessMode: { not: "PRIVATE" },
              submissions: { none: { userId: user.id } },
            },
          })
        : prisma.campaign.count({ where: { status: "LIVE", accessMode: { not: "PRIVATE" } } }),
    ]);

    return NextResponse.json({
      posts: serializeBigInts(posts),
      featuredCampaigns: serializeBigInts(liveCampaigns),
      unclippedCampaignsCount: unjoinedCount,
      currentUserId: user?.id ?? null,
    });
  } catch (err) {
    console.error("GET /api/feed error:", err);
    return NextResponse.json({ error: "Failed to load feed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to post to the community." }, { status: 401 });

    const body = await req.json();
    const parsed = createPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid post" },
        { status: 400 }
      );
    }

    const mod = sanitizePostBody(parsed.data.body);
    if (!mod.ok) {
      return NextResponse.json({ error: mod.reason }, { status: 422 });
    }

    const pollOptionsJson =
      parsed.data.postType === "POLL" && parsed.data.pollOptions
        ? parsed.data.pollOptions.map((label) => ({
            id: `opt_${crypto.randomBytes(3).toString("hex")}`,
            label,
          }))
        : undefined;

    const post = await prisma.feedPost.create({
      data: {
        authorId: user.id,
        postType: parsed.data.postType,
        body: mod.clean,
        pollOptionsJson,
        moderationStatus: "APPROVED",
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            stateName: true,
            approvedViewsTotal: true,
          },
        },
        votes: true,
        replies: true,
      },
    });

    return NextResponse.json({ ok: true, post: serializeBigInts(post) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/feed error:", err);
    return NextResponse.json({ error: "Failed to publish post" }, { status: 500 });
  }
}
