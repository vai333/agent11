"use client";

export type Contact = {
  id: string;
  name: string;
  role: string;
  aliases: string[];
  phoneNumber: string;
  preferredLanguage: string;
  toneNotes: string | null;
  contextNotes: string | null;
  _count?: { callTasks: number };
};

export type Turn = { role: "agent" | "user"; message: string; time_in_call_secs?: number };

export type Task = {
  id: string;
  batchId: string;
  contactId: string;
  contact: Pick<Contact, "id" | "name" | "role"> & Partial<Contact>;
  mode: "ASK" | "EXPLAIN";
  questionOrTopic: string;
  objective?: string;
  firstMessage?: string;
  knowledgeBrief?: string | null;
  status: string;
  isSimulated: boolean;
  conversationId: string | null;
  extractedAnswer: string | null;
  answerJson: { headline: string; points: string[]; action?: string | null } | null;
  callSuccessful: string | null;
  transcriptJson?: Turn[] | null;
  durationSecs: number | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Batch = {
  id: string;
  inputType: string;
  rawCommandText: string | null;
  documentName: string | null;
  documentSummary: string | null;
  createdAt: string;
  tasks: Task[];
};

export type Profile = {
  fullName: string;
  voiceId: string | null;
  agentId: string | null;
  phoneNumberId: string | null;
  transparentDisclosure: boolean;
  requireConfirmDispatch: boolean;
  simulationMode: boolean;
  voiceProvider: "ELEVENLABS" | "BOLNA";
  onboardingCompleted: boolean;
};

export type Integrations = {
  gemini: boolean;
  elevenlabs: boolean;
  agent: boolean;
  phone: boolean;
  webhookSecret: boolean;
  bolnaKey: boolean;
  bolnaAgent: boolean;
  simulationForcedByEnv: boolean;
  database: boolean;
};

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json", ...(init?.headers ?? {}) } : init?.headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { data, status: res.status });
  return data as T;
}

export const STATUS: Record<string, { label: string; tone: "idle" | "live" | "ok" | "bad" }> = {
  PENDING_CONFIRM: { label: "Awaiting review", tone: "idle" },
  QUEUED: { label: "Queued", tone: "idle" },
  DIALING: { label: "Dialing…", tone: "live" },
  IN_PROGRESS: { label: "On the call", tone: "live" },
  COMPLETED: { label: "Answered", tone: "ok" },
  FAILED: { label: "Failed", tone: "bad" },
  NO_ANSWER: { label: "No answer", tone: "bad" },
};

export const isActive = (s: string) => ["QUEUED", "DIALING", "IN_PROGRESS"].includes(s);

export const mmss = (secs?: number | null) => {
  if (secs == null) return "--:--";
  const s = Math.max(0, Math.round(secs));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const maskPhone = (p: string) => (p.length > 7 ? `${p.slice(0, 5)} ••• ${p.slice(-3)}` : p);

export const ROLE_ALIASES: Record<string, string[]> = {
  Mother: ["Mummy", "Mom", "Maa"],
  Father: ["Papa", "Pita ji", "Dad"],
  Brother: ["Bhai", "Bhaiya"],
  Sister: ["Didi", "Sis"],
  Spouse: ["Wife", "Husband"],
  "Legal Counsel": ["my lawyer", "legal"],
  CFO: ["CFO", "finance"],
  COO: ["COO", "operations", "ops"],
  "Head of Marketing": ["marketing", "CMO"],
  "CA / Accountant": ["CA", "accountant"],
  "Executive Assistant": ["EA", "assistant"],
  Doctor: ["doctor", "Dr"],
};

export const toneOf = (role: string) => {
  const r = role.toLowerCase();
  if (/mother|father|brother|sister|spouse|wife|husband|son|daughter/.test(r)) return "pink";
  if (/legal|counsel|lawyer/.test(r)) return "blue";
  if (/cfo|finance|accountant|ca\b/.test(r)) return "lavender";
  if (/marketing|sales|cmo/.test(r)) return "mint";
  if (/ops|coo|operation/.test(r)) return "peach";
  return "gold";
};
