import "server-only";
import type { CallTask, Contact, UserProfile } from "@prisma/client";
import { env } from "./env";
import type { TranscriptTurnT } from "../validators";

const API = "https://api.bolna.ai";

export class BolnaError extends Error {}

async function bolna<T>(path: string, init?: RequestInit): Promise<T> {
  const key = env.bolnaKey();
  if (!key) throw new BolnaError("BOLNA_API_KEY is not set.");
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const body = await res.text();
  if (!res.ok) {
    let msg = body;
    try {
      const j = JSON.parse(body);
      msg = j?.message ?? j?.detail ?? body;
      if (typeof msg !== "string") msg = JSON.stringify(msg);
    } catch {}
    throw new BolnaError(`Bolna ${res.status}: ${msg.slice(0, 300)}`);
  }
  return JSON.parse(body) as T;
}

/** Variables available to the agent's prompt and welcome message ({{name}}). Same set as the ElevenLabs agent. */
export function userData(task: CallTask, contact: Contact, profile: UserProfile) {
  return {
    owner_name: profile.fullName,
    contact_name: contact.name,
    relationship: contact.role,
    preferred_language: contact.preferredLanguage,
    tone_notes: contact.toneNotes || "Warm, polite, concise",
    mode: task.mode,
    objective: task.objective,
    first_message: task.firstMessage,
    knowledge_brief: task.knowledgeBrief || "None",
    disclosure_instruction: profile.transparentDisclosure
      ? `Clearly introduce yourself as an AI voice assistant calling on behalf of ${profile.fullName}.`
      : `Speak warmly on behalf of ${profile.fullName}.`,
  };
}

export async function startBolnaCall(task: CallTask, contact: Contact, profile: UserProfile) {
  const agentId = env.bolnaAgent();
  if (!agentId) throw new BolnaError("No Bolna agent id. Set BOLNA_AGENT_ID.");
  const from = env.bolnaFrom();
  return bolna<{ message?: string; status?: string; execution_id?: string }>("/call", {
    method: "POST",
    body: JSON.stringify({
      agent_id: agentId,
      recipient_phone_number: contact.phoneNumber,
      ...(from ? { from_phone_number: from } : {}),
      user_data: userData(task, contact, profile),
    }),
  });
}

export type BolnaExecution = {
  id?: string;
  status?: string;
  termination_reason?: string | null;
  conversation_duration?: number | null;
  total_cost?: number | null;
  transcript?: string | null;
  summary?: string | null;
  error_message?: string | null;
  answered_by_voice_mail?: boolean | null;
  updated_at?: string | null;
  initiated_at?: string | null;
  telephony_data?: { duration?: number | null } | null;
  extracted_data?: Record<string, Record<string, { subjective?: string; objective?: string }>> | null;
};

export const getBolnaExecution = (id: string) => bolna<BolnaExecution>(`/executions/${encodeURIComponent(id)}`);

/** "assistant: hi\nuser: hello" -> turns. Multi-line messages are joined onto the previous turn. */
export function parseBolnaTranscript(t?: string | null): TranscriptTurnT[] {
  const turns: TranscriptTurnT[] = [];
  for (const line of (t ?? "").split("\n")) {
    const m = line.match(/^(assistant|user|agent|human)\s*:\s*(.*)$/i);
    if (m) turns.push({ role: /^(assistant|agent)$/i.test(m[1]) ? "agent" : "user", message: m[2].trim() });
    else if (turns.length && line.trim()) turns[turns.length - 1].message += ` ${line.trim()}`;
  }
  return turns.filter((x) => x.message);
}

/** Where we are in a call: still going, or finished (with how it ended). */
export function bolnaState(status?: string): "active" | "dialing" | "done" | "no_answer" | "failed" {
  switch (status) {
    case "completed":
      return "done";
    case "no-answer":
    case "busy":
      return "no_answer";
    case "failed":
    case "error":
    case "canceled":
    case "stopped":
    case "balance-low":
      return "failed";
    case "in-progress":
    case "call-disconnected":
      return "active";
    default:
      return "dialing"; // scheduled, queued, rescheduled, initiated, ringing
  }
}

/** Best one-line answer Bolna gives us: the configured summary, else the extraction summary. */
export function bolnaAnswer(ex: BolnaExecution): string {
  if (ex.summary?.trim()) return ex.summary.trim();
  const sub = ex.extracted_data?.General?.["Call Summary"]?.subjective;
  return sub?.trim() ?? "";
}

/** Bolna timestamps sometimes omit the timezone; they are UTC. */
export const bolnaTime = (s?: string | null) => (s ? Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`) : NaN);

/**
 * Bolna can leave a finished call at "call-disconnected" for a long time. Once it has been quiet for 45s
 * the transcript is complete, so we treat it as done.
 */
export function bolnaSettled(ex: BolnaExecution) {
  return ex.status === "call-disconnected" && Date.now() - bolnaTime(ex.updated_at) > 45_000;
}

/** Best duration we can get, in seconds. */
export function bolnaDuration(ex: BolnaExecution): number | null {
  if ((ex.conversation_duration ?? 0) > 0) return Math.round(ex.conversation_duration!);
  if ((ex.telephony_data?.duration ?? 0) > 0) return Math.round(ex.telephony_data!.duration!);
  const span = (bolnaTime(ex.updated_at) - bolnaTime(ex.initiated_at)) / 1000;
  return span > 0 && span < 3600 ? Math.round(span) : null;
}
