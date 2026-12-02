import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { UPI_ID_REGEX } from "@/lib/guardrails";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  stateName: z.string().trim().min(2).max(50).optional(),
  cityName: z.string().trim().max(50).optional(),
  upiId: z
    .string()
    .trim()
    .regex(UPI_ID_REGEX, "Enter a valid UPI ID (e.g., name@okicici or mobile@ybl).")
    .optional()
    .or(z.literal("")),
});

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data" },
      { status: 400 }
    );
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      ...(parsed.data.stateName ? { stateName: parsed.data.stateName } : {}),
      ...(parsed.data.cityName !== undefined ? { cityName: parsed.data.cityName } : {}),
      ...(parsed.data.upiId !== undefined ? { upiId: parsed.data.upiId || null } : {}),
    },
  });

  return NextResponse.json({ ok: true, user: serializeBigInts(updated) });
}
