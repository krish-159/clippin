import { NextResponse } from "next/server";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { getCreatorWalletSummary } from "@/lib/ledger";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const summary = await getCreatorWalletSummary(user.id);
  return NextResponse.json({
    wallet: serializeBigInts(summary),
    upiId: user.upiId,
    approvedViewsTotal: Number(user.approvedViewsTotal),
  });
}
