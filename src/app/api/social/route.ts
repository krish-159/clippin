import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  encryptOAuthToken,
  getCurrentUser,
  serializeBigInts,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { fetchRecentShortsForAccount, verifyPublicBioCodeLive } from "@/lib/social-api";

const initSchema = z.object({
  platform: z.enum(["INSTAGRAM", "YOUTUBE", "X"]),
  handle: z.string().trim().min(2).max(60),
});

const verifySchema = z.object({
  accountId: z.string().min(1),
});

const oauthSchema = z.object({
  platform: z.enum(["INSTAGRAM", "YOUTUBE"]),
  handle: z.string().trim().min(2).max(60),
});

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (req.nextUrl.searchParams.get("recent_shorts") === "1") {
    const ytAccount = user.socialAccounts.find(
      (a) => a.platform === "YOUTUBE" && a.verifiedAt
    );
    if (!ytAccount) {
      return NextResponse.json({ shorts: [], connected: false });
    }
    const shorts = await fetchRecentShortsForAccount({
      handle: ytAccount.handle,
      oauthTokenEnc: ytAccount.oauthTokenEnc,
    });
    return NextResponse.json({
      shorts,
      connected: true,
      accountId: ytAccount.id,
      handle: ytAccount.handle,
    });
  }

  return NextResponse.json({ socialAccounts: serializeBigInts(user.socialAccounts) });
}

export async function POST(req: NextRequest) {
  if (!assertSameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const action = body.action as string;

  if (action === "bio_init") {
    const parsed = initSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid platform or handle." }, { status: 400 });
    }
    const cleanHandle = parsed.data.handle.replace(/^@/, "").toLowerCase();
    const existingOwner = await prisma.socialAccount.findUnique({
      where: { platform_handle: { platform: parsed.data.platform, handle: cleanHandle } },
    });
    if (existingOwner && existingOwner.userId !== user.id) {
      return NextResponse.json(
        { error: "This social handle is already linked to another Clippin account." },
        { status: 409 }
      );
    }

    const bioCode = `CLIPPIN-${crypto.randomInt(1000, 9999)}`;
    const account = existingOwner
      ? await prisma.socialAccount.update({
          where: { id: existingOwner.id },
          data: { bioCode },
        })
      : await prisma.socialAccount.create({
          data: {
            userId: user.id,
            platform: parsed.data.platform,
            handle: cleanHandle,
            bioCode,
          },
        });

    return NextResponse.json({ ok: true, account: serializeBigInts(account) });
  }

  if (action === "bio_verify") {
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Account ID required." }, { status: 400 });
    }
    const account = await prisma.socialAccount.findFirst({
      where: { id: parsed.data.accountId, userId: user.id },
    });
    if (!account) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    if (!account.bioCode) {
      return NextResponse.json({ error: "Generate a bio verification code first." }, { status: 400 });
    }

    const verified = await verifyPublicBioCodeLive({
      platform: account.platform,
      handle: account.handle,
      bioCode: account.bioCode,
    });
    if (!verified) {
      return NextResponse.json(
        { error: `Could not find ${account.bioCode} in @${account.handle}'s public bio yet.` },
        { status: 400 }
      );
    }

    const updated = await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        verifiedAt: new Date(),
        externalUserId: account.externalUserId ?? `bio_${account.platform}_${account.handle}`,
        followerCount: account.followerCount || 1240,
      },
    });
    return NextResponse.json({ ok: true, account: serializeBigInts(updated) });
  }

  if (action === "oauth_connect") {
    if (process.env.SOCIAL_API_MODE === "live") {
      return NextResponse.json(
        { error: "Direct mock OAuth connect is disabled when SOCIAL_API_MODE=live." },
        { status: 403 }
      );
    }

    const parsed = oauthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid OAuth payload." }, { status: 400 });
    }
    const cleanHandle = parsed.data.handle.replace(/^@/, "").toLowerCase();
    const existingOwner = await prisma.socialAccount.findUnique({
      where: { platform_handle: { platform: parsed.data.platform, handle: cleanHandle } },
    });
    if (existingOwner && existingOwner.userId !== user.id) {
      return NextResponse.json(
        { error: "This social handle is already linked to another account." },
        { status: 409 }
      );
    }

    const mockToken = encryptOAuthToken(
      `mock_readonly_${parsed.data.platform.toLowerCase()}_${cleanHandle}_${Date.now()}`
    );

    const account = existingOwner
      ? await prisma.socialAccount.update({
          where: { id: existingOwner.id },
          data: {
            oauthTokenEnc: mockToken,
            analyticsEnabled: true,
            verifiedAt: existingOwner.verifiedAt ?? new Date(),
            followerCount: existingOwner.followerCount || 8400,
          },
        })
      : await prisma.socialAccount.create({
          data: {
            userId: user.id,
            platform: parsed.data.platform,
            handle: cleanHandle,
            externalUserId: `oauth_${parsed.data.platform}_${cleanHandle}`,
            oauthTokenEnc: mockToken,
            analyticsEnabled: true,
            verifiedAt: new Date(),
            followerCount: 8400,
          },
        });

    return NextResponse.json({ ok: true, account: serializeBigInts(account) });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  if (!assertSameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing account id" }, { status: 400 });

  const account = await prisma.socialAccount.findFirst({
    where: { id, userId: user.id },
  });
  if (!account) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await prisma.socialAccount.update({
    where: { id: account.id },
    data: {
      oauthTokenEnc: null,
      analyticsEnabled: false,
    },
  });

  return NextResponse.json({ ok: true });
}
