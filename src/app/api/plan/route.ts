import { NextResponse } from "next/server";
import { prisma, getProfile } from "@/lib/server/prisma";
import { env } from "@/lib/server/env";
import { planWithGemini } from "@/lib/server/gemini";
import { fallbackPlan } from "@/lib/server/fallback";
import type { PlanOutputT } from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX = 10 * 1024 * 1024;
const DOC_TYPES: Record<string, string> = { pdf: "application/pdf", txt: "text/plain", md: "text/markdown" };

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return bad("Send the command as multipart/form-data.");
  }
  const text = String(form.get("textCommand") ?? "").trim();
  const dictated = form.get("voice") === "1";
  const audio = form.get("audio");
  const doc = form.get("document");
  let selectedIds: string[] = [];
  try {
    selectedIds = JSON.parse(String(form.get("selectedContactIds") ?? "[]"));
    if (!Array.isArray(selectedIds)) selectedIds = [];
  } catch {}

  const hasAudio = audio instanceof File && audio.size > 0;
  const hasDoc = doc instanceof File && doc.size > 0;
  if (!text && !hasAudio && !hasDoc) return bad("Say or type a command first.");
  if (audio instanceof File && audio.size === 0) return bad("The recording was empty. Try holding the mic a little longer.");
  if (hasAudio && (audio as File).size > MAX) return bad("Recording is over 10 MB. Keep voice commands under a few minutes.");
  if (hasDoc && (doc as File).size > MAX) return bad("Document is over 10 MB.");

  let docInfo: { name: string; mime: string; buf: Buffer } | undefined;
  if (hasDoc) {
    const f = doc as File;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    const mime = DOC_TYPES[ext];
    if (!mime) return bad("Attach a PDF, TXT or MD file.");
    docInfo = { name: f.name, mime, buf: Buffer.from(await f.arrayBuffer()) };
  }

  const [profile, contacts] = await Promise.all([getProfile(), prisma.contact.findMany({ orderBy: { createdAt: "asc" } })]);
  if (!contacts.length) return bad("Add at least one person to your Inner Circle first.");
  const selected = contacts.filter((c) => selectedIds.includes(c.id));

  let plan: PlanOutputT;
  let planner: "gemini" | "rules" = "gemini";
  try {
    if (env.ai()) {
      plan = await planWithGemini({
        profile,
        contacts,
        text: text || undefined,
        dictated,
        audio: hasAudio ? { mime: ((audio as File).type || "audio/webm").split(";")[0], data: Buffer.from(await (audio as File).arrayBuffer()).toString("base64") } : undefined,
        document: docInfo ? { mime: docInfo.mime, name: docInfo.name, data: docInfo.buf.toString("base64") } : undefined,
        selectedContacts: selected,
      });
    } else {
      if (hasAudio && !text)
        return bad("Voice commands need an AI key (GEMINI_API_KEY or OPENROUTER_API_KEY) for transcription. Type the command for now, or add the key (see Setup).", 422);
      planner = "rules";
      plan = fallbackPlan({
        profile,
        contacts,
        text: text || "Explain this document",
        selectedContacts: selected,
        document: docInfo ? { name: docInfo.name, text: docInfo.mime === "application/pdf" ? "" : docInfo.buf.toString("utf8") } : undefined,
      });
    }
  } catch (e) {
    return bad(`Planner failed: ${(e as Error).message.slice(0, 200)}`, 502);
  }

  if (!plan.plannedCalls.length)
    return NextResponse.json(
      { error: "I couldn't match anyone in your Inner Circle. Mention a name, nickname or role, or pick people below.", plan, planner },
      { status: 422 },
    );

  const batch = await prisma.dispatchBatch.create({
    data: {
      inputType: hasDoc ? "DOCUMENT" : hasAudio ? "VOICE" : "TEXT",
      rawCommandText: plan.interpretedCommand || text,
      documentName: docInfo?.name ?? null,
      documentSummary: plan.documentSummary ?? null,
      tasks: {
        create: plan.plannedCalls.map((c) => ({
          contactId: c.contactId,
          mode: c.mode,
          questionOrTopic: c.questionOrTopic,
          objective: c.objective,
          firstMessage: c.firstMessage,
          knowledgeBrief: c.knowledgeBrief ?? null,
          status: "PENDING_CONFIRM",
        })),
      },
    },
    include: { tasks: { include: { contact: true }, orderBy: { createdAt: "asc" } } },
  });

  return NextResponse.json({ batch, unmatchedPeople: plan.unmatchedPeople, planner, requireConfirm: profile.requireConfirmDispatch });
}
