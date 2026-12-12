import { NextResponse, after } from "next/server";
import { prisma, getProfile } from "@/lib/server/prisma";
import { dialTasks, runSimulations } from "@/lib/server/calls";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const old = await prisma.callTask.findUnique({ where: { id } });
  if (!old) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  const clone = await prisma.callTask.create({
    data: {
      batchId: old.batchId,
      contactId: old.contactId,
      mode: old.mode,
      questionOrTopic: old.questionOrTopic,
      objective: old.objective,
      firstMessage: old.firstMessage,
      knowledgeBrief: old.knowledgeBrief,
      status: "QUEUED",
    },
    include: { contact: true },
  });
  const sim = await dialTasks([clone], await getProfile());
  if (sim.length) after(() => runSimulations(sim));
  const fresh = await prisma.callTask.findUnique({ where: { id: clone.id }, include: { contact: true } });
  return NextResponse.json({ task: fresh });
}
