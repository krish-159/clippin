import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { buildSessionCookieOptions, signSessionToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const isLive = process.env.SOCIAL_API_MODE === "live";

    let email: string;
    let name: string;
    let avatarUrl: string | null = null;
    let redirectTo = sp.get("next") || "/feed";

    if (isLive) {
      // Strictly reject ?demo= or ?email= bypasses in live mode
      const code = sp.get("code");
      const rawState = sp.get("state") || "";
      const [stateToken, encodedNext] = rawState.split(":");
      const cookieState = req.cookies.get("clippin_oauth_state")?.value || "";

      if (
        !code ||
        !stateToken ||
        !cookieState ||
        stateToken.length !== cookieState.length ||
        !crypto.timingSafeEqual(Buffer.from(stateToken), Buffer.from(cookieState))
      ) {
        return NextResponse.redirect(new URL("/?auth_error=invalid_oauth_state", req.url));
      }

      if (encodedNext) {
        try {
          const decoded = Buffer.from(encodedNext, "base64url").toString("utf8");
          if (decoded.startsWith("/")) redirectTo = decoded;
        } catch {
          // keep default
        }
      }

      const clientId = process.env.GOOGLE_CLIENT_ID || "";
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
      const redirectUri = `${appUrl}/api/auth/google/callback`;

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }).toString(),
      });

      if (!tokenRes.ok) {
        return NextResponse.redirect(new URL("/?auth_error=oauth_token_failed", req.url));
      }
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        return NextResponse.redirect(new URL("/?auth_error=oauth_no_token", req.url));
      }

      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!userInfoRes.ok) {
        return NextResponse.redirect(new URL("/?auth_error=oauth_userinfo_failed", req.url));
      }
      const profile = (await userInfoRes.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };
      if (!profile.email || !profile.email_verified) {
        return NextResponse.redirect(new URL("/?auth_error=email_not_verified", req.url));
      }

      email = profile.email.toLowerCase();
      name = profile.name || email.split("@")[0];
      avatarUrl = profile.picture || null;
    } else {
      // Mock mode demo sign-in (only available when SOCIAL_API_MODE !== "live")
      const demo = sp.get("demo");
      if (demo === "brand") {
        email = "growth@seekho.in";
        name = "Siddharth Rao";
      } else if (demo === "aarav" || !sp.get("email")) {
        email = "aarav.sharma@clippin.in";
        name = "Aarav Sharma";
      } else {
        email = sp.get("email")!;
        name = sp.get("name") || email.split("@")[0];
      }
    }

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name,
          avatarUrl,
          stateName: "Maharashtra",
          cityName: "Mumbai",
          roles: ["CREATOR"],
        },
      });
    } else if (avatarUrl && !user.avatarUrl) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { avatarUrl },
      });
    }

    if (user.isBanned) {
      return NextResponse.redirect(new URL("/?auth_error=banned", req.url));
    }

    const token = await signSessionToken({ userId: user.id, roles: user.roles });
    const safeRedirect = redirectTo.startsWith("/") ? redirectTo : "/feed";
    const res = NextResponse.redirect(new URL(safeRedirect, req.url));
    res.cookies.set({ ...buildSessionCookieOptions(), value: token });
    res.cookies.delete("clippin_oauth_state");
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return NextResponse.redirect(new URL("/?auth_error=oauth_failed", req.url));
  }
}
