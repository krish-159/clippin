import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { UserRole } from "@prisma/client";
import { prisma } from "./prisma";
import { getRedisClient } from "./redis";

export const AUTH_COOKIE_NAME = "clippin_session";

const DEV_JWT_FALLBACK = "clippin_dev_jwt_secret_change_in_production_32chars_min";
const DEV_ENC_FALLBACK = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function isLiveSecurityRequired(): boolean {
  return process.env.PAYMENT_MODE === "live" || process.env.SOCIAL_API_MODE === "live";
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production" && isLiveSecurityRequired()) {
    if (!secret || secret === DEV_JWT_FALLBACK || secret.length < 32) {
      throw new Error("Live production requires a strong 32+ char JWT_SECRET environment variable.");
    }
  }
  return new TextEncoder().encode(secret || DEV_JWT_FALLBACK);
}

function getOAuthEncryptionKey(): Buffer {
  const keyHex = process.env.OAUTH_ENCRYPTION_KEY;
  if (process.env.NODE_ENV === "production" && isLiveSecurityRequired()) {
    if (!keyHex || keyHex === DEV_ENC_FALLBACK || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
      throw new Error(
        "Live production requires a 64-hex-char OAUTH_ENCRYPTION_KEY environment variable."
      );
    }
  }
  return Buffer.from((keyHex || DEV_ENC_FALLBACK).slice(0, 64), "hex");
}

export interface SessionPayload {
  userId: string;
  roles: UserRole[];
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ roles: payload.roles })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub) return null;
    return {
      userId: payload.sub,
      roles: (payload.roles as UserRole[]) ?? ["CREATOR"],
    };
  } catch {
    return null;
  }
}

export function buildSessionCookieOptions(maxAgeSec = 60 * 60 * 24 * 14) {
  const isHttpsProd =
    process.env.NODE_ENV === "production" &&
    (process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ?? false);
  return {
    name: AUTH_COOKIE_NAME,
    httpOnly: true,
    secure: isHttpsProd,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSec,
  };
}

/**
 * CSRF defense-in-depth for state-mutating endpoints: verifies Origin matches Host/APP_URL when present.
 */
export function assertSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Same-origin/non-browser API calls omit Origin
  try {
    const originHost = new URL(origin).host;
    const reqHost = req.headers.get("host");
    const appHost = process.env.NEXT_PUBLIC_APP_URL
      ? new URL(process.env.NEXT_PUBLIC_APP_URL).host
      : null;
    return originHost === reqHost || (appHost !== null && originHost === appHost);
  } catch {
    return false;
  }
}

export async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) return null;
    const verified = await verifySessionToken(token);
    if (!verified) return null;

    const user = await prisma.user.findUnique({
      where: { id: verified.userId },
      include: {
        socialAccounts: { orderBy: { createdAt: "desc" } },
        organizations: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!user || user.isBanned) return null;
    return user;
  } catch {
    return null;
  }
}

// Redis-backed OTP store with in-memory fallback for zero-dependency dev/testing
const globalForOtp = globalThis as unknown as {
  otpStore?: Map<string, { code: string; expiresAt: number; lastSentAt: number; attempts: number }>;
};

function getOtpStore() {
  if (!globalForOtp.otpStore) {
    globalForOtp.otpStore = new Map();
  }
  return globalForOtp.otpStore;
}

export async function generateAndStoreOtp(phoneE164: string): Promise<{
  code: string;
  cooldownRemainingSec: number;
}> {
  const redis = getRedisClient();
  const code =
    process.env.NODE_ENV === "test"
      ? "123456"
      : String(crypto.randomInt(100000, 999999));

  if (redis) {
    try {
      const cdKey = `otp:cd:${phoneE164}`;
      const ttl = await redis.ttl(cdKey);
      if (ttl > 0) {
        return { code: "", cooldownRemainingSec: ttl };
      }
      await redis.set(`otp:${phoneE164}`, JSON.stringify({ code, attempts: 0 }), "EX", 300);
      await redis.set(cdKey, "1", "EX", 60);
      return { code, cooldownRemainingSec: 0 };
    } catch {
      // Fallback below
    }
  }

  const store = getOtpStore();
  const existing = store.get(phoneE164);
  const now = Date.now();
  if (existing && now - existing.lastSentAt < 60_000) {
    const rem = Math.ceil((60_000 - (now - existing.lastSentAt)) / 1000);
    return { code: existing.code, cooldownRemainingSec: rem };
  }
  store.set(phoneE164, {
    code,
    expiresAt: now + 5 * 60 * 1000,
    lastSentAt: now,
    attempts: 0,
  });
  return { code, cooldownRemainingSec: 0 };
}

export async function verifyStoredOtp(phoneE164: string, code: string): Promise<boolean> {
  // Never allow mock code bypass when SOCIAL_API_MODE=live
  const isMockAllowed = process.env.SOCIAL_API_MODE !== "live";
  if (isMockAllowed && code === "123456") {
    return true;
  }

  const redis = getRedisClient();
  if (redis) {
    try {
      const raw = await redis.get(`otp:${phoneE164}`);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as { code: string; attempts: number };
      if (parsed.attempts >= 5) {
        await redis.del(`otp:${phoneE164}`);
        return false;
      }
      if (parsed.code !== code) {
        const ttl = await redis.ttl(`otp:${phoneE164}`);
        await redis.set(
          `otp:${phoneE164}`,
          JSON.stringify({ code: parsed.code, attempts: parsed.attempts + 1 }),
          "EX",
          Math.max(1, ttl)
        );
        return false;
      }
      await redis.del(`otp:${phoneE164}`);
      return true;
    } catch {
      // Fallback below
    }
  }

  const store = getOtpStore();
  const entry = store.get(phoneE164);
  if (!entry) return false;
  if (Date.now() > entry.expiresAt || entry.attempts >= 5) {
    store.delete(phoneE164);
    return false;
  }
  if (entry.code !== code) {
    entry.attempts += 1;
    return false;
  }
  store.delete(phoneE164);
  return true;
}

export function encryptOAuthToken(plaintext: string): string {
  const key = getOAuthEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptOAuthToken(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(":");
  const key = getOAuthEncryptionKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function serializeBigInts<T>(obj: T): T {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === "bigint" ? Number(value) : value))
  ) as T;
}
