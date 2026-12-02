import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { sanitizePostBody } from "@/lib/guardrails";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  action: z.enum(["LIKE", "VOTE", "REPLY"]),
  optionId: z.string().optional(),
  body: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to interact." }, { status: 401 });

  const { id } = await context.params;
  const json = await req.json();
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const { action, optionId, body } = parsed.data;

  if (action === "LIKE") {
    const updated = await prisma.feedPost.update({
      where: { id },
      data: { likesCount: { increment: 1 } },
    });
    return NextResponse.json({ ok: true, likesCount: updated.likesCount });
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
