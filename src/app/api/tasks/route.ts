import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { ACTIVE } from "@/lib/validators";
import { settleOverdueSimulations, syncLiveTasks } from "@/lib/server/calls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Only what the answer cards need. Transcripts and long instructions are fetched on demand (GET /api/tasks/[id]). */
const taskSelect = {
  id: true,
  batchId: true,
  contactId: true,
  mode: true,
  questionOrTopic: true,
  status: true,
  isSimulated: true,
  provider: true,
  conversationId: true,
  extractedAnswer: true,
  answerJson: true,
  durationSecs: true,
  errorMessage: true,
  createdAt: true,
  updatedAt: true,
  contact: { select: { id: true, name: true, role: true } },
} as const;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const mode = url.searchParams.get("mode");
  const taskWhere = {
    status: status ? { in: status.split(",") } : { not: "PENDING_CONFIRM" },
    ...(mode ? { mode } : {}),
  };
  const query = () =>
    prisma.dispatchBatch.findMany({
      where: { tasks: { some: taskWhere } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        inputType: true,
        rawCommandText: true,
        documentName: true,
        createdAt: true,
        tasks: { where: taskWhere, select: taskSelect, orderBy: { createdAt: "asc" } },
      },
    });

  let batches = await query();
  // Only do the (slower) live-call housekeeping when something is actually in flight.
  const inFlight = batches.some((b) => b.tasks.some((t) => (ACTIVE as readonly string[]).includes(t.status)));
  if (inFlight) {
    await Promise.all([settleOverdueSimulations().catch(() => null), syncLiveTasks().catch(() => null)]);
    batches = await query();
  }
  return NextResponse.json({ batches });
}
