import "server-only";
import { Prisma, type CallTask, type Contact, type UserProfile } from "@prisma/client";
import { prisma } from "./prisma";
import { env, isSimulation } from "./env";
import { simulateWithGemini, summarizeCall } from "./gemini";
import { briefFromText, quickBrief, type Brief } from "../brief";
import { scriptedSimulation } from "./fallback";
import { getConversation, normalizeTranscript, startOutboundCall, type XiConversation } from "./elevenlabs";
import { bolnaAnswer, bolnaDuration, bolnaSettled, bolnaState, getBolnaExecution, parseBolnaTranscript, startBolnaCall, type BolnaExecution } from "./bolna";
import type { TranscriptTurnT } from "../validators";

type TaskWithContact = CallTask & { contact: Contact };

/** Crisp notes for a finished call: the AI writes them when a key is set, otherwise terse notes from what was said. */
export async function makeBrief(task: CallTask, transcript: TranscriptTurnT[], fallbackText = ""): Promise<Brief> {
  if (env.ai() && transcript.some((t) => t.role === "user")) {
    try {
      const [contact, profile] = await Promise.all([prisma.contact.findUnique({ where: { id: task.contactId }, select: { name: true } }), prisma.userProfile.findUnique({ where: { id: "default_owner" }, select: { fullName: true } })]);
      return await summarizeCall({ owner: profile?.fullName ?? "the owner", contactName: contact?.name ?? "Them", mode: task.mode, question: task.questionOrTopic, transcript });
    } catch {}
  }
  return transcript.length ? quickBrief(transcript, fallbackText) : fallbackText ? briefFromText(fallbackText) : { headline: "No answer given", points: [] };
}

const briefData = (b: Brief) => ({ answerJson: b as unknown as Prisma.InputJsonValue, extractedAnswer: b.headline });

/** Shared by the webhook and the manual sync: turn an ElevenLabs conversation into a dashboard answer. */
export async function applyConversation(task: CallTask, data: XiConversation) {
  const transcript = normalizeTranscript(data.transcript);
  const dc = data.analysis?.data_collection_results ?? {};
  const answer = (dc.answer_summary?.value as string | undefined) || data.analysis?.transcript_summary || "";
  const success = data.analysis?.call_successful ?? "unknown";
  const userSpoke = transcript.some((t) => t.role === "user");
  const failed = data.status === "failed" || (!userSpoke && transcript.length <= 1);
  const brief = failed ? null : await makeBrief(task, transcript, answer);
  return prisma.callTask.update({
    where: { id: task.id },
    data: {
      status: failed ? (transcript.length ? "NO_ANSWER" : "FAILED") : "COMPLETED",
      ...(brief ? briefData(brief) : { extractedAnswer: null }),
      callSuccessful: success,
      transcriptSummary: data.analysis?.transcript_summary ?? null,
      transcriptJson: transcript as unknown as Prisma.InputJsonValue,
      durationSecs: data.metadata?.call_duration_secs ?? null,
      errorMessage: failed ? data.metadata?.termination_reason ?? "The call did not connect." : null,
    },
  });
}

/** Bolna: turn an execution into a dashboard answer. Does nothing while the call is still going. */
export async function applyBolna(task: CallTask, ex: BolnaExecution) {
  const state = bolnaSettled(ex) ? "done" : bolnaState(ex.status);
  if (state === "dialing") return null;
  if (state === "active") {
    if (task.status === "DIALING") await prisma.callTask.update({ where: { id: task.id }, data: { status: "IN_PROGRESS" } });
    return null;
  }
  const transcript = parseBolnaTranscript(ex.transcript);
  const durationSecs = bolnaDuration(ex);
  const base = { transcriptJson: transcript as unknown as Prisma.InputJsonValue, durationSecs, transcriptSummary: ex.summary ?? null };
  if (state === "no_answer")
    return prisma.callTask.update({ where: { id: task.id }, data: { ...base, status: "NO_ANSWER", errorMessage: ex.termination_reason ? `No answer (${ex.termination_reason}).` : "No answer." } });
  if (state === "failed") {
    const why = ex.status === "balance-low" ? "Your Bolna balance is too low to place this call." : ex.error_message || ex.termination_reason || `Call ${ex.status}.`;
    return prisma.callTask.update({ where: { id: task.id }, data: { ...base, status: "FAILED", errorMessage: String(why).slice(0, 400) } });
  }
  const userSpoke = transcript.some((t) => t.role === "user");
  if (ex.answered_by_voice_mail || !userSpoke)
    return prisma.callTask.update({ where: { id: task.id }, data: { ...base, status: "NO_ANSWER", errorMessage: ex.answered_by_voice_mail ? "Reached voicemail." : "Nobody spoke on the call." } });
  // Bolna's own summary is a narrative paragraph, so it is only a last-resort fallback: we write crisp notes ourselves.
  const brief = await makeBrief(task, transcript, bolnaAnswer(ex));
  return prisma.callTask.update({
    where: { id: task.id },
    data: { ...base, ...briefData(brief), status: "COMPLETED", callSuccessful: "success", errorMessage: null },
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
    result = env.ai()
      ? await simulateWithGemini({ owner, contact: task.contact, mode: task.mode, objective: task.objective, firstMessage: task.firstMessage, knowledgeBrief: task.knowledgeBrief })
      : scriptedSimulation({ owner, contact: task.contact, mode: task.mode, questionOrTopic: task.questionOrTopic, firstMessage: task.firstMessage });
  } catch {
    result = scriptedSimulation({ owner, contact: task.contact, mode: task.mode, questionOrTopic: task.questionOrTopic, firstMessage: task.firstMessage });
  }
  const brief = await makeBrief(task, result.transcript, result.extractedAnswer);
  await prisma.callTask.updateMany({
    where: { id: taskId, status: { in: ["QUEUED", "DIALING", "IN_PROGRESS"] } },
    data: {
      status: "COMPLETED",
      ...briefData(brief),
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

/** Seeded sample numbers (+91 90000 0000X) are placeholders, never dial them for real. */
export const isPlaceholderNumber = (n: string) => /^\+91900000000\d$/.test(n);

/** Seconds assumed for a live call whose real duration isn't known yet (matches the agent's max duration). */
export const ASSUMED_LIVE_CALL_SECS = 120;

/** Live-minute budget from AGENT11_LIVE_MINUTES_BUDGET (unset = no limit). Counts real durations plus assumptions for unsynced calls. */
export async function liveBudget() {
  const raw = process.env.AGENT11_LIVE_MINUTES_BUDGET;
  const budgetSecs = raw && Number(raw) > 0 ? Number(raw) * 60 : null;
  const live = await prisma.callTask.findMany({
    where: { isSimulated: false, provider: { in: ["ELEVENLABS", "BOLNA"] }, status: { in: ["DIALING", "IN_PROGRESS", "COMPLETED", "NO_ANSWER"] } },
    select: { durationSecs: true, status: true },
  });
  const usedSecs = live.reduce((n, t) => n + (t.durationSecs ?? (t.status === "NO_ANSWER" ? 0 : ASSUMED_LIVE_CALL_SECS)), 0);
  return { budgetSecs, usedSecs, remainingSecs: budgetSecs == null ? null : Math.max(0, budgetSecs - usedSecs) };
}

/** Dial every task in parallel. Returns ids that should get a background simulation. */
export async function dialTasks(tasks: TaskWithContact[], profile: UserProfile) {
  const sim = isSimulation(profile);
  const simulateIds: string[] = [];
  // Live safety: cap how many calls can start so the budget is never exceeded.
  let allowed = tasks.length;
  if (!sim) {
    const b = await liveBudget();
    if (b.remainingSecs != null) allowed = Math.floor(b.remainingSecs / ASSUMED_LIVE_CALL_SECS);
  }
  let started = 0;
  const plan = tasks.map((t) => {
    if (sim) return { t, reason: null as string | null };
    if (isPlaceholderNumber(t.contact.phoneNumber))
      return { t, reason: `${t.contact.name}'s number is a placeholder. Edit the contact and add a real number first.` };
    if (started >= allowed) return { t, reason: "Live-minute budget reached, so this call was not placed. Raise AGENT11_LIVE_MINUTES_BUDGET to allow more." };
    started++;
    return { t, reason: null };
  });
  await Promise.allSettled(
    plan.map(async ({ t, reason }) => {
      if (reason) {
        await prisma.callTask.update({ where: { id: t.id }, data: { status: "FAILED", isSimulated: false, errorMessage: reason } });
        return;
      }
      if (sim) {
        await prisma.callTask.update({
          where: { id: t.id },
          data: { status: "DIALING", isSimulated: true, provider: "SIMULATION", conversationId: `sim_conv_${t.id}`, errorMessage: null },
        });
        simulateIds.push(t.id);
        return;
      }
      try {
        if (profile.voiceProvider === "BOLNA") {
          const r = await startBolnaCall(t, t.contact, profile);
          if (!r.execution_id) throw new Error(r.message || "Bolna did not accept the call");
          await prisma.callTask.update({
            where: { id: t.id },
            data: { status: "DIALING", isSimulated: false, provider: "BOLNA", conversationId: r.execution_id, errorMessage: null },
          });
          return;
        }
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

/**
 * Pull results for live calls straight from ElevenLabs while they are active.
 * This is what makes local testing work without a public webhook (the webhook still works when configured).
 */
export async function syncLiveTasks() {
  const tasks = await prisma.callTask.findMany({
    where: { isSimulated: false, provider: { in: ["ELEVENLABS", "BOLNA"] }, status: { in: ["DIALING", "IN_PROGRESS"] }, conversationId: { not: null }, updatedAt: { lt: new Date(Date.now() - 5000) } },
    take: 5,
  });
  await Promise.allSettled(
    tasks.map(async (t) => {
      if (t.provider === "BOLNA") {
        await applyBolna(t, await getBolnaExecution(t.conversationId!));
        return;
      }
      if (!env.xiKey()) return;
      const conv = await getConversation(t.conversationId!);
      if (conv.status === "done" || conv.status === "failed") await applyConversation(t, conv);
      else if (conv.status === "in-progress" && t.status === "DIALING") await prisma.callTask.update({ where: { id: t.id }, data: { status: "IN_PROGRESS" } });
    }),
  );
}
