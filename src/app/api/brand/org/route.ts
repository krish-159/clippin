import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { GSTIN_REGEX } from "@/lib/guardrails";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  name: z.string().trim().min(2, "Brand name is required").max(80),
  category: z.string().trim().min(2),
  logoUrl: z.string().trim().optional().or(z.literal("")),
  websiteUrl: z.string().trim().url("Enter a valid website URL").optional().or(z.literal("")),
  socialUrl: z.string().trim().optional().or(z.literal("")),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(GSTIN_REGEX, "Invalid 15-digit GSTIN format (e.g. 27AABCS1429B1Z5).")
    .optional()
    .or(z.literal("")),
  billingName: z.string().trim().min(2, "Billing contact name is required").max(80),
  billingEmail: z.string().trim().email("Valid billing email required"),
  verificationRequested: z.boolean().default(false),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ organizations: serializeBigInts(user.organizations) });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid brand details" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existing = user.organizations[0];

    const org = existing
      ? await prisma.organization.update({
          where: { id: existing.id },
          data: {
            name: d.name,
            category: d.category,
            logoUrl: d.logoUrl || null,
            websiteUrl: d.websiteUrl || null,
            socialUrl: d.socialUrl || null,
            gstin: d.gstin || null,
            billingName: d.billingName,
            billingEmail: d.billingEmail,
            verificationRequested: d.verificationRequested,
          },
        })
      : await prisma.organization.create({
          data: {
            ownerId: user.id,
            name: d.name,
            category: d.category,
            logoUrl: d.logoUrl || null,
            websiteUrl: d.websiteUrl || null,
            socialUrl: d.socialUrl || null,
            gstin: d.gstin || null,
            billingName: d.billingName,
            billingEmail: d.billingEmail,
            verificationRequested: d.verificationRequested,
          },
        });

    if (!user.roles.includes("BRAND")) {
      await prisma.user.update({
        where: { id: user.id },
        data: { roles: { push: "BRAND" } },
      });
    }

    return NextResponse.json({ ok: true, organization: serializeBigInts(org) });
  } catch (err) {
    console.error("POST /api/brand/org error:", err);
    return NextResponse.json({ error: "Failed to save brand organization" }, { status: 500 });
  }
}
