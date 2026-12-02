import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, getCurrentUser, serializeBigInts } from "@/lib/auth";
import { sanitizePostBody } from "@/lib/guardrails";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

const schema = z.object({
  action: z.enum(["LIKE", "VOTE", "REPLY"]),
  optionId: z.string().optional(),
  body: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!assertSameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to interact." }, { status: 401 });

  const rl = await checkRateLimit({ key: `feed_int:${user.id}`, limit: 40, windowSec: 60 });
  if (!rl.allowed) {
    return NextResponse.json({ error: "Slow down and try again shortly." }, { status: 429 });
  }

  const { id } = await context.params;
  const json = await req.json();
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const { action, optionId, body } = parsed.data;

  if (action === "LIKE") {
    // Deduplicated per-user like toggle
    const existing = await prisma.feedLike.findUnique({
      where: { postId_userId: { postId: id, userId: user.id } },
    });

    const updated = await prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.feedLike.delete({ where: { id: existing.id } });
        return tx.feedPost.update({
          where: { id },
          data: { likesCount: { decrement: 1 } },
        });
      }
      await tx.feedLike.create({ data: { postId: id, userId: user.id } });
      return tx.feedPost.update({
        where: { id },
        data: { likesCount: { increment: 1 } },
      });
    });

    return NextResponse.json({
      ok: true,
      liked: !existing,
      likesCount: Math.max(0, updated.likesCount),
    });
  }

  if (action === "VOTE") {
    if (!optionId) return NextResponse.json({ error: "Missing optionId" }, { status: 400 });
    await prisma.pollVote.upsert({
      where: { postId_userId: { postId: id, userId: user.id } },
      create: { postId: id, userId: user.id, optionId },
      update: { optionId },
    });
    const votes = await prisma.pollVote.findMany({ where: { postId: id } });
    return NextResponse.json({ ok: true, votes });
  }

  if (action === "REPLY") {
    const mod = sanitizePostBody(body || "");
    if (!mod.ok) return NextResponse.json({ error: mod.reason }, { status: 422 });
    const reply = await prisma.feedReply.create({
      data: { postId: id, authorId: user.id, body: mod.clean },
      include: {
        author: { select: { id: true, name: true, approvedViewsTotal: true } },
      },
    });
    return NextResponse.json({ ok: true, reply: serializeBigInts(reply) });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
