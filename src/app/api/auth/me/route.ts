import { NextResponse } from "next/server";
import { getCurrentUser, serializeBigInts } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null, notifications: [] });
  }
  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  return NextResponse.json({
    user: serializeBigInts(user),
    notifications,
  });
}
