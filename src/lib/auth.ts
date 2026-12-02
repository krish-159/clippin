import crypto from "crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { UserRole } from "@prisma/client";
import { prisma } from "./prisma";

export const AUTH_COOKIE_NAME = "clippin_session";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET || "clippin_dev_jwt_secret_change_in_production_32chars_min";
  return new TextEncoder().encode(secret);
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
  return {
    name: AUTH_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSec,
  };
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

// In-memory OTP store for mock / dev WhatsApp OTP verification
const globalForOtp = globalThis as unknown as {
  otpStore?: Map<string, { code: string; expiresAt: number; lastSentAt: number }>;
};

function getOtpStore() {
  if (!globalForOtp.otpStore) {
    globalForOtp.otpStore = new Map();
  }
  return globalForOtp.otpStore;
}

export function generateAndStoreOtp(phoneE164: string): {
  code: string;
  cooldownRemainingSec: number;
} {
  const store = getOtpStore();
  const existing = store.get(phoneE164);
  const now = Date.now();
  if (existing && now - existing.lastSentAt < 60_000) {
    const rem = Math.ceil((60_000 - (now - existing.lastSentAt)) / 1000);
    return { code: existing.code, cooldownRemainingSec: rem };
  }
  // Deterministic 6-digit OTP in mock mode or random
  const code =
    process.env.NODE_ENV === "test"
      ? "123456"
      : String(Math.floor(100000 + Math.random() * 900000));
  store.set(phoneE164, {
    code,
    expiresAt: now + 5 * 60 * 1000,
    lastSentAt: now,
  });
  return { code, cooldownRemainingSec: 0 };
}

export function verifyStoredOtp(phoneE164: string, code: string): boolean {
  // Allow 123456 in mock mode for frictionless local evaluation
  if (process.env.SOCIAL_API_MODE !== "live" && code === "123456") {
    return true;
  }
  const store = getOtpStore();
  const entry = store.get(phoneE164);
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    store.delete(phoneE164);
    return false;
  }
  if (entry.code !== code) return false;
  store.delete(phoneE164);
  return true;
}

export function encryptOAuthToken(plaintext: string): string {
  const keyHex =
    process.env.OAUTH_ENCRYPTION_KEY ||
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  const key = Buffer.from(keyHex.slice(0, 64), "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptOAuthToken(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(":");
  const keyHex =
    process.env.OAUTH_ENCRYPTION_KEY ||
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  const key = Buffer.from(keyHex.slice(0, 64), "hex");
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
