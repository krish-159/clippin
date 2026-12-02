import { NextRequest, NextResponse } from "next/server";
import { getTimeUntilMondayIstReset } from "@/lib/format";
import { getLeaderboard } from "@/lib/redis";

export async function GET(req: NextRequest) {
  try {
    const tabParam = req.nextUrl.searchParams.get("tab");
    const limitParam = Number(req.nextUrl.searchParams.get("limit") || "15");
    const tab = tabParam === "earnings_all" ? "earnings_all" : "views_weekly";
    const entries = await getLeaderboard(tab, Math.min(50, Math.max(3, limitParam)));

    return NextResponse.json({
      tab,
      resetIn: getTimeUntilMondayIstReset(),
      entries,
    });
  } catch (err) {
    console.error("GET /api/leaderboard error:", err);
    return NextResponse.json({ error: "Failed to load leaderboard" }, { status: 500 });
  }
}
