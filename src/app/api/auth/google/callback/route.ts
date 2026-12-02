import { NextRequest, NextResponse } from "next/server";
import { buildSessionCookieOptions, signSessionToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const demo = searchParams.get("demo");
    const redirectTo = searchParams.get("next") || "/feed";

    let email = "aarav.sharma@clippin.in";
    let name = "Aarav Sharma";
    if (demo === "brand") {
      email = "growth@seekho.in";
      name = "Siddharth Rao";
    } else if (searchParams.get("email")) {
      email = searchParams.get("email")!;
      name = searchParams.get("name") || email.split("@")[0];
    }

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name,
          stateName: "Maharashtra",
          cityName: "Mumbai",
          roles: ["CREATOR"],
        },
      });
    }

    if (user.isBanned) {
      return NextResponse.redirect(new URL("/?auth_error=banned", req.url));
    }

    const token = await signSessionToken({ userId: user.id, roles: user.roles });
    const safeRedirect = redirectTo.startsWith("/") ? redirectTo : "/feed";
    const res = NextResponse.redirect(new URL(safeRedirect, req.url));
    res.cookies.set({ ...buildSessionCookieOptions(), value: token });
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return NextResponse.redirect(new URL("/?auth_error=oauth_failed", req.url));
  }
}
