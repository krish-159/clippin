import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  buildSessionCookieOptions,
  serializeBigInts,
  signSessionToken,
  verifyStoredOtp,
} from "@/lib/auth";
import { INDIAN_PHONE_REGEX } from "@/lib/guardrails";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const schema = z.object({
  phoneE164: z.string().trim().regex(INDIAN_PHONE_REGEX),
  code: z.string().trim().length(6, "Enter the 6-digit OTP."),
  name: z.string().trim().min(2).max(60).optional(),
  stateName: z.string().trim().max(40).optional(),
  fpVisitorId: z.string().trim().max(120).optional(),
  isAdultIndianResident: z.boolean().refine((v) => v === true, {
    message: "You must confirm you are 18+ and an Indian resident.",
  }),
});

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
    }

    const ip = getClientIp(req);
    const rl = await checkRateLimit({ key: `otp_verify:${ip}`, limit: 10, windowSec: 600 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many verification attempts. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid verification payload" },
        { status: 400 }
      );
    }

    const { phoneE164, code, name, stateName, fpVisitorId } = parsed.data;
    const valid = await verifyStoredOtp(phoneE164, code);
    if (!valid) {
      return NextResponse.json({ error: "Invalid or expired OTP code." }, { status: 401 });
    }

    // Check FingerprintJS ban evasion
    if (fpVisitorId) {
      const bannedMatch = await prisma.user.findFirst({
        where: { fpVisitorId, isBanned: true },
        select: { id: true },
      });
      if (bannedMatch) {
        return NextResponse.json(
          { error: "Access restricted due to prior policy violation." },
          { status: 403 }
        );
      }
    }

    let user = await prisma.user.findUnique({ where: { phoneE164 } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          phoneE164,
          name: name || `Creator ${phoneE164.slice(-4)}`,
          stateName: stateName || "Maharashtra",
          cityName: "Mumbai",
          fpVisitorId: fpVisitorId || null,
          roles: ["CREATOR"],
        },
      });
    } else if (user.isBanned) {
      return NextResponse.json({ error: "Account is suspended." }, { status: 403 });
    } else if (fpVisitorId && !user.fpVisitorId) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { fpVisitorId },
      });
    }

    const token = await signSessionToken({ userId: user.id, roles: user.roles });
    const res = NextResponse.json({ ok: true, user: serializeBigInts(user) });
    res.cookies.set({ ...buildSessionCookieOptions(), value: token });
    return res;
  } catch (err) {
    console.error("OTP verify error:", err);
    return NextResponse.json({ error: "Authentication failed" }, { status: 500 });
  }
}
