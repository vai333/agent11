import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { settleOverdueSimulations, syncLiveTasks } from "@/lib/server/calls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const mode = url.searchParams.get("mode");
  await Promise.all([settleOverdueSimulations().catch(() => null), syncLiveTasks().catch(() => null)]);

  const taskWhere = {
    status: status ? { in: status.split(",") } : { not: "PENDING_CONFIRM" },
    ...(mode ? { mode } : {}),
  };
  const batches = await prisma.dispatchBatch.findMany({
    where: { tasks: { some: taskWhere } },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { tasks: { where: taskWhere, include: { contact: true }, orderBy: { createdAt: "asc" } } },
  });
  return NextResponse.json({ batches });
}
