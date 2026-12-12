import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { applyBolna, applyConversation, completeSimulation } from "@/lib/server/calls";
import { getBolnaExecution } from "@/lib/server/bolna";
import { getConversation } from "@/lib/server/elevenlabs";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const task = await prisma.callTask.findUnique({ where: { id } });
  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  if (task.isSimulated) {
    await completeSimulation(id);
  } else {
    if (!task.conversationId) return NextResponse.json({ error: "This call has no conversation id yet." }, { status: 409 });
    try {
      if (task.provider === "BOLNA") {
        await applyBolna(task, await getBolnaExecution(task.conversationId));
        const fresh = await prisma.callTask.findUnique({ where: { id }, include: { contact: true } });
        return NextResponse.json({ task: fresh });
      }
      const conv = await getConversation(task.conversationId);
      if (conv.status === "done" || conv.status === "failed") await applyConversation(task, conv);
      else if (conv.status === "in-progress" && task.status === "DIALING")
        await prisma.callTask.update({ where: { id }, data: { status: "IN_PROGRESS" } });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 502 });
    }
  }
  const fresh = await prisma.callTask.findUnique({ where: { id }, include: { contact: true } });
  return NextResponse.json({ task: fresh });
}
