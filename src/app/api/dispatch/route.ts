import { NextResponse, after } from "next/server";
import { prisma, getProfile } from "@/lib/server/prisma";
import { DispatchBody } from "@/lib/validators";
import { dialTasks, runSimulations } from "@/lib/server/calls";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const parsed = DispatchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { batchId, tasks = [], removeTaskIds = [] } = parsed.data;

  const batch = await prisma.dispatchBatch.findUnique({ where: { id: batchId } });
  if (!batch) return NextResponse.json({ error: "Batch not found" }, { status: 404 });

  if (removeTaskIds.length)
    await prisma.callTask.deleteMany({ where: { id: { in: removeTaskIds }, batchId, status: "PENDING_CONFIRM" } });

  await Promise.all(
    tasks.map((t) =>
      prisma.callTask.updateMany({
        where: { id: t.id, batchId, status: "PENDING_CONFIRM" },
        data: {
          questionOrTopic: t.questionOrTopic,
          objective: t.objective,
          firstMessage: t.firstMessage,
          knowledgeBrief: t.knowledgeBrief ?? null,
          ...(t.contactId ? { contactId: t.contactId } : {}),
        },
      }),
    ),
  );
  await prisma.callTask.updateMany({ where: { batchId, status: "PENDING_CONFIRM" }, data: { status: "QUEUED" } });

  const [profile, queued] = await Promise.all([
    getProfile(),
    prisma.callTask.findMany({ where: { batchId, status: "QUEUED" }, include: { contact: true } }),
  ]);
  const simIds = await dialTasks(queued, profile);
  if (simIds.length) after(() => runSimulations(simIds));

  const fresh = await prisma.callTask.findMany({ where: { batchId }, include: { contact: true } });
  return NextResponse.json({ tasks: fresh });
}
