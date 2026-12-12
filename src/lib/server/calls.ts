import "server-only";
import { Prisma, type CallTask, type Contact, type UserProfile } from "@prisma/client";
import { prisma } from "./prisma";
import { env, isSimulation } from "./env";
import { extractAnswer, simulateWithGemini } from "./gemini";
import { scriptedSimulation } from "./fallback";
import { normalizeTranscript, startOutboundCall, type XiConversation } from "./elevenlabs";
import type { TranscriptTurnT } from "../validators";

type TaskWithContact = CallTask & { contact: Contact };

/** Shared by the webhook and the manual sync: turn an ElevenLabs conversation into a dashboard answer. */
export async function applyConversation(task: CallTask, data: XiConversation) {
  const transcript = normalizeTranscript(data.transcript);
  const dc = data.analysis?.data_collection_results ?? {};
  let answer = (dc.answer_summary?.value as string | undefined) || data.analysis?.transcript_summary || "";
  let success = data.analysis?.call_successful ?? "unknown";
  if (!answer && transcript.length && env.gemini()) {
    try {
      const x = await extractAnswer({ question: task.questionOrTopic, mode: task.mode, transcript });
      answer = x.answer;
      if (success === "unknown") success = x.success ? "success" : "failure";
    } catch {}
  }
  const userSpoke = transcript.some((t) => t.role === "user");
  const failed = data.status === "failed" || (!userSpoke && transcript.length <= 1);
  return prisma.callTask.update({
    where: { id: task.id },
    data: {
      status: failed ? (transcript.length ? "NO_ANSWER" : "FAILED") : "COMPLETED",
      extractedAnswer: answer || (failed ? null : "Call completed. Open the transcript for details."),
      callSuccessful: success,
      transcriptSummary: data.analysis?.transcript_summary ?? null,
      transcriptJson: transcript as unknown as Prisma.InputJsonValue,
      durationSecs: data.metadata?.call_duration_secs ?? null,
      errorMessage: failed ? data.metadata?.termination_reason ?? "The call did not connect." : null,
    },
  });
}

/** Simulation: generate a realistic call and complete the task. */
export async function completeSimulation(taskId: string) {
  const task = await prisma.callTask.findUnique({ where: { id: taskId }, include: { contact: true } });
  if (!task || task.status === "COMPLETED") return;
  const profile = await prisma.userProfile.findUnique({ where: { id: "default_owner" } });
  const owner = profile?.fullName ?? "the owner";
  let result: { transcript: TranscriptTurnT[]; extractedAnswer: string; durationSecs: number };
  try {
    result = env.gemini()
      ? await simulateWithGemini({ owner, contact: task.contact, mode: task.mode, objective: task.objective, firstMessage: task.firstMessage, knowledgeBrief: task.knowledgeBrief })
      : scriptedSimulation({ owner, contact: task.contact, mode: task.mode, questionOrTopic: task.questionOrTopic, firstMessage: task.firstMessage });
  } catch {
    result = scriptedSimulation({ owner, contact: task.contact, mode: task.mode, questionOrTopic: task.questionOrTopic, firstMessage: task.firstMessage });
  }
  await prisma.callTask.updateMany({
    where: { id: taskId, status: { in: ["QUEUED", "DIALING", "IN_PROGRESS"] } },
    data: {
      status: "COMPLETED",
      extractedAnswer: result.extractedAnswer,
      callSuccessful: "success",
      transcriptJson: result.transcript as unknown as Prisma.InputJsonValue,
      transcriptSummary: result.extractedAnswer,
      durationSecs: Math.round(result.durationSecs),
    },
  });
}

/** How long a simulated call "rings and talks" before it completes. */
export const SIM_MS = () => 5000 + Math.floor(Math.random() * 3000);

/**
 * Lazy safety net for serverless: if a simulated task is overdue (the background job was cut off),
 * complete it when the dashboard polls.
 */
export async function settleOverdueSimulations() {
  const overdue = await prisma.callTask.findMany({
    where: { isSimulated: true, status: { in: ["DIALING", "IN_PROGRESS"] }, updatedAt: { lt: new Date(Date.now() - 12000) } },
    select: { id: true },
    take: 10,
  });
  await Promise.allSettled(overdue.map((t) => completeSimulation(t.id)));
  // move freshly dialing simulated calls to "in progress" after a couple of seconds for a live feel
  await prisma.callTask.updateMany({
    where: { isSimulated: true, status: "DIALING", updatedAt: { lt: new Date(Date.now() - 2500) } },
    data: { status: "IN_PROGRESS" },
  });
}

/** Dial every task in parallel. Returns ids that should get a background simulation. */
export async function dialTasks(tasks: TaskWithContact[], profile: UserProfile) {
  const sim = isSimulation(profile);
  const simulateIds: string[] = [];
  await Promise.allSettled(
    tasks.map(async (t) => {
      if (sim) {
        await prisma.callTask.update({
          where: { id: t.id },
          data: { status: "DIALING", isSimulated: true, provider: "SIMULATION", conversationId: `sim_conv_${t.id}`, errorMessage: null },
        });
        simulateIds.push(t.id);
        return;
      }
      try {
        const r = await startOutboundCall(t, t.contact, profile);
        if (r.success === false) throw new Error(r.message || "ElevenLabs rejected the call");
        await prisma.callTask.update({
          where: { id: t.id },
          data: { status: "DIALING", isSimulated: false, provider: "ELEVENLABS", conversationId: r.conversation_id ?? null, callSid: r.callSid ?? null, errorMessage: null },
        });
      } catch (e) {
        await prisma.callTask.update({ where: { id: t.id }, data: { status: "FAILED", errorMessage: (e as Error).message.slice(0, 500) } });
      }
    }),
  );
  return simulateIds;
}

export async function runSimulations(ids: string[]) {
  await Promise.allSettled(
    ids.map(async (id) => {
      await new Promise((r) => setTimeout(r, 2200));
      await prisma.callTask.updateMany({ where: { id, status: "DIALING" }, data: { status: "IN_PROGRESS" } });
      await new Promise((r) => setTimeout(r, SIM_MS()));
      await completeSimulation(id);
    }),
  );
}
