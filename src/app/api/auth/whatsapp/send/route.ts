import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, generateAndStoreOtp } from "@/lib/auth";
import { INDIAN_PHONE_REGEX } from "@/lib/guardrails";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const schema = z.object({
  phoneE164: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid Indian mobile number (+91 followed by 10 digits)."),
});

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
    }

    const ip = getClientIp(req);
    const rl = await checkRateLimit({ key: `otp_send:${ip}`, limit: 5, windowSec: 300 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many OTP requests. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid phone number" },
        { status: 400 }
      );
    }

    const { phoneE164 } = parsed.data;
    const { code, cooldownRemainingSec } = await generateAndStoreOtp(phoneE164);

    if (cooldownRemainingSec > 0) {
      return NextResponse.json(
        { error: `Please wait ${cooldownRemainingSec}s before requesting a new OTP.` },
        { status: 429 }
      );
    }

    if (process.env.SOCIAL_API_MODE === "live") {
      const apiKey = process.env.GUPSHUP_API_KEY;
      const sourceNum = process.env.GUPSHUP_SOURCE_NUMBER;
      const appName = process.env.GUPSHUP_APP_NAME || "clippin";
      if (!apiKey || !sourceNum) {
        return NextResponse.json(
          { error: "WhatsApp OTP provider credentials are not configured." },
          { status: 500 }
        );
      }

      const params = new URLSearchParams({
        channel: "whatsapp",
        source: sourceNum,
        destination: phoneE164.replace("+", ""),
        "src.name": appName,
        message: JSON.stringify({
          type: "text",
          text: `Your clippin.in verification code is ${code}. Valid for 5 minutes. Do not share it.`,
        }),
      });

      const gwRes = await fetch("https://api.gupshup.io/wa/api/v1/msg", {
        method: "POST",
        headers: {
          apikey: apiKey,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });
      if (!gwRes.ok) {
        console.error("[WhatsApp LIVE] Gupshup error:", await gwRes.text());
        return NextResponse.json({ error: "Failed to dispatch WhatsApp OTP." }, { status: 502 });
      }
    } else {
      console.info(`[WhatsApp MOCK OTP] Phone: ${phoneE164} -> Code: ${code} (or use 123456)`);
    }

    return NextResponse.json({
      ok: true,
      mode: process.env.SOCIAL_API_MODE === "live" ? "live" : "mock",
      message:
        process.env.SOCIAL_API_MODE === "live"
          ? "OTP sent on WhatsApp."
          : "Mock OTP logged to server console (use 123456 or console code).",
    });
  } catch (err) {
    console.error("OTP send error:", err);
    return NextResponse.json({ error: "Failed to send OTP" }, { status: 500 });
  }
}
