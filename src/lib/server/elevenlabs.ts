import "server-only";
import crypto from "node:crypto";
import type { CallTask, Contact, UserProfile } from "@prisma/client";
import { env } from "./env";
import type { TranscriptTurnT } from "../validators";

const API = "https://api.elevenlabs.io/v1/convai";

export class XiError extends Error {}

async function xi<T>(path: string, init?: RequestInit): Promise<T> {
  const key = env.xiKey();
  if (!key) throw new XiError("ELEVENLABS_API_KEY is not set. Add it in your environment, or switch on Simulation Mode in Setup.");
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "xi-api-key": key, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const body = await res.text();
  if (!res.ok) {
    let msg = body;
    try {
      const j = JSON.parse(body);
      msg = j?.detail?.message ?? j?.detail ?? j?.message ?? body;
      if (typeof msg !== "string") msg = JSON.stringify(msg);
    } catch {}
    throw new XiError(`ElevenLabs ${res.status}: ${msg.slice(0, 300)}`);
  }
  return JSON.parse(body) as T;
}

export async function startOutboundCall(task: CallTask, contact: Contact, profile: UserProfile) {
  const agentId = env.agentId(profile);
  const phoneId = env.phoneId(profile);
  if (!agentId) throw new XiError("No ElevenLabs agent id. Set ELEVENLABS_AGENT_ID or add it in Setup.");
  if (!phoneId) throw new XiError("No ElevenLabs phone number id. Set ELEVENLABS_PHONE_NUMBER_ID or add it in Setup.");
  const voiceId = env.voiceId(profile);
  const body: Record<string, unknown> = {
    agent_id: agentId,
    agent_phone_number_id: phoneId,
    to_number: contact.phoneNumber,
    call_recording_enabled: true,
    conversation_initiation_client_data: {
      dynamic_variables: {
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
          ? "Clearly introduce yourself as an AI voice assistant calling on behalf of owner_name."
          : "Speak warmly on behalf of owner_name.",
      },
      ...(voiceId ? { conversation_config_override: { tts: { voice_id: voiceId } } } : {}),
    },
  };
  return xi<{ success?: boolean; message?: string; conversation_id?: string; callSid?: string }>("/twilio/outbound-call", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type XiConversation = {
  conversation_id?: string;
  status?: string;
  transcript?: { role: string; message?: string | null; time_in_call_secs?: number }[];
  metadata?: { call_duration_secs?: number; termination_reason?: string; error?: unknown };
  analysis?: {
    call_successful?: string;
    transcript_summary?: string;
    data_collection_results?: Record<string, { value?: unknown }>;
  };
};

export function getConversation(id: string) {
  return xi<XiConversation>(`/conversations/${encodeURIComponent(id)}`);
}

export function normalizeTranscript(t: XiConversation["transcript"]): TranscriptTurnT[] {
  return (t ?? [])
    .filter((x) => x.message)
    .map((x) => ({ role: x.role === "agent" ? "agent" : "user", message: String(x.message), time_in_call_secs: x.time_in_call_secs }));
}

/** Verify `elevenlabs-signature: t=<ts>,v0=<hex hmac-sha256 of "<ts>.<body>">`. */
export function verifyWebhook(raw: string, header: string | null, secret: string, toleranceSecs = 30 * 60) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=") as [string, string]));
  const t = Number(parts.t);
  const sig = parts.v0;
  if (!t || !sig) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSecs) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
