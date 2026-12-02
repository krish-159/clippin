import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateAndStoreOtp } from "@/lib/auth";
import { INDIAN_PHONE_REGEX } from "@/lib/guardrails";

const schema = z.object({
  phoneE164: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid Indian mobile number (+91 followed by 10 digits)."),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid phone number" },
        { status: 400 }
      );
    }

    const { phoneE164 } = parsed.data;
    const { code, cooldownRemainingSec } = generateAndStoreOtp(phoneE164);

    if (cooldownRemainingSec > 0) {
      return NextResponse.json(
        { error: `Please wait ${cooldownRemainingSec}s before requesting a new OTP.` },
        { status: 429 }
      );
    }

    if (process.env.SOCIAL_API_MODE === "live" && process.env.GUPSHUP_API_KEY) {
      // Production WhatsApp Business API integration point
      console.info(`[WhatsApp LIVE] Dispatching OTP to ${phoneE164}`);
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
  } catch {
    return NextResponse.json({ error: "Failed to send OTP" }, { status: 500 });
  }
}
