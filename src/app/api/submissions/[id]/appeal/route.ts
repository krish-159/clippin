import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  appealText: z.string().trim().min(10, "Explain why your clip satisfies the brief (min 10 chars).").max(500),
  proofVideoUrl: z.string().trim().url("Must be a valid video URL").optional().or(z.literal("")),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid appeal" },
      { status: 400 }
    );
  }

  const sub = await prisma.submission.findFirst({
    where: { id, userId: user.id },
  });
  if (!sub) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

  if (sub.appealUsed) {
    return NextResponse.json(
      { error: "Only 1 appeal is permitted per submitted clip." },
      { status: 409 }
    );
  }

  if (sub.rejectionCode === "NON_GENUINE_VIEWS" && !parsed.data.proofVideoUrl) {
    return NextResponse.json(
      { error: "An analytics screen recording URL is mandatory when appealing non-genuine view rejections." },
      { status: 400 }
    );
  }

  const updated = await prisma.submission.update({
    where: { id: sub.id },
    data: {
      appealText: parsed.data.appealText,
      proofVideoUrl: parsed.data.proofVideoUrl || sub.proofVideoUrl,
      appealUsed: true,
      status: "PENDING_REVIEW",
    },
  });

  return NextResponse.json({ ok: true, submission: serializeBigInts(updated) });
}
