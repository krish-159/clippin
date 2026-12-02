import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const nextPath = req.nextUrl.searchParams.get("next") || "/feed";
  const safeNext = nextPath.startsWith("/") ? nextPath : "/feed";

  if (process.env.SOCIAL_API_MODE !== "live") {
    const demo = req.nextUrl.searchParams.get("demo") || "aarav";
    return NextResponse.redirect(
      new URL(
        `/api/auth/google/callback?demo=${encodeURIComponent(demo)}&next=${encodeURIComponent(safeNext)}`,
        req.url
      )
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
  if (!clientId) {
    return NextResponse.redirect(new URL("/?auth_error=google_not_configured", req.url));
  }

  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = `${appUrl}/api/auth/google/callback`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", `${state}:${Buffer.from(safeNext).toString("base64url")}`);
  authUrl.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set({
    name: "clippin_oauth_state",
    value: state,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
