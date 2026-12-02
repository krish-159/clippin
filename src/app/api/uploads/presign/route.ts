import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, getCurrentUser } from "@/lib/auth";

const schema = z.object({
  purpose: z.enum(["proof_video", "brand_logo"]),
  filename: z.string().trim().min(1).max(120),
  contentType: z.string().trim().min(3).max(80),
  sizeBytes: z.number().int().positive().max(52_428_800), // 50MB max
});

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function buildS3PresignedPutUrl(params: {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  objectKey: string;
  contentType: string;
  expiresSec?: number;
}) {
  const expiresSec = params.expiresSec ?? 300;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const host = params.endpoint
    ? new URL(params.endpoint).host
    : `${params.bucket}.s3.${params.region}.amazonaws.com`;
  const pathPrefix = params.endpoint ? `/${params.bucket}` : "";
  const canonicalUri = `${pathPrefix}/${params.objectKey}`;
  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;

  const queryParams = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${params.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresSec),
    "X-Amz-SignedHeaders": "content-type;host",
  });
  queryParams.sort();

  const canonicalHeaders = `content-type:${params.contentType}\nhost:${host}\n`;
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    queryParams.toString(),
    canonicalHeaders,
    "content-type;host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  queryParams.set("X-Amz-Signature", signature);
  const base = params.endpoint ? params.endpoint.replace(/\/$/, "") : `https://${host}`;
  return `${base}${canonicalUri}?${queryParams.toString()}`;
}

export async function POST(req: NextRequest) {
  if (!assertSameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid upload request" },
      { status: 400 }
    );
  }

  const { purpose, filename, contentType } = parsed.data;
  const allowedTypes =
    purpose === "proof_video"
      ? ["video/mp4", "video/quicktime", "video/webm"]
      : ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

  if (!allowedTypes.includes(contentType)) {
    return NextResponse.json(
      { error: `Unsupported file type (${contentType}) for ${purpose}.` },
      { status: 400 }
    );
  }

  const safeExt = filename.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "bin";
  const objectKey = `${purpose}/${user.id}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${safeExt}`;

  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  const region = process.env.S3_REGION || "ap-south-1";
  const endpoint = process.env.S3_ENDPOINT || undefined;

  if (bucket && accessKeyId && secretAccessKey) {
    const uploadUrl = buildS3PresignedPutUrl({
      bucket,
      region,
      endpoint,
      accessKeyId,
      secretAccessKey,
      objectKey,
      contentType,
    });
    const publicBase =
      process.env.S3_PUBLIC_BASE_URL?.replace(/\/$/, "") ||
      `https://${bucket}.s3.${region}.amazonaws.com`;
    return NextResponse.json({
      ok: true,
      mode: "s3",
      uploadUrl,
      publicUrl: `${publicBase}/${objectKey}`,
    });
  }

  // Mock fallback when S3/R2 env vars are unset in local dev
  return NextResponse.json({
    ok: true,
    mode: "mock",
    uploadUrl: null,
    publicUrl: `https://cdn.clippin.in/mock-uploads/${objectKey}`,
  });
}
