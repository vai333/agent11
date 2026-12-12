import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Answered calls from the last 35 days; the client groups them by local day (see lib/savings.ts). */
export async function GET() {
  const since = new Date(Date.now() - 35 * 24 * 3600 * 1000);
  const tasks = await prisma.callTask.findMany({
    where: { status: "COMPLETED", createdAt: { gte: since } },
    select: { createdAt: true, batchId: true, mode: true, durationSecs: true, isSimulated: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ tasks });
}
