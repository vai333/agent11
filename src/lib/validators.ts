import { z } from "zod";

/** Normalise a phone number to E.164; a bare 10-digit Indian mobile gets +91. */
export function toE164(raw: string): string | null {
  const s = raw.replace(/[\s\-().]/g, "");
  if (/^[6-9]\d{9}$/.test(s)) return `+91${s}`;
  if (/^0[6-9]\d{9}$/.test(s)) return `+91${s.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(s)) return `+${s}`;
  if (/^\+[1-9]\d{7,14}$/.test(s)) return s;
  return null;
}

export const LANGUAGES = ["English", "Hinglish", "Hindi", "Regional"] as const;

export const ContactInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  role: z.string().trim().min(1, "Role is required").max(60),
  aliases: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  phoneNumber: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const e = toE164(v);
      if (!e) {
        ctx.addIssue({ code: "custom", message: "Use E.164 format, e.g. +919812345678" });
        return z.NEVER;
      }
      return e;
    }),
  preferredLanguage: z.enum(LANGUAGES).default("English"),
  toneNotes: z.string().trim().max(400).optional().nullable(),
  contextNotes: z.string().trim().max(1000).optional().nullable(),
});

export const ProfileInput = z.object({
  fullName: z.string().trim().min(1).max(80).optional(),
  voiceId: z.string().trim().max(80).optional().nullable(),
  agentId: z.string().trim().max(80).optional().nullable(),
  phoneNumberId: z.string().trim().max(80).optional().nullable(),
  transparentDisclosure: z.boolean().optional(),
  requireConfirmDispatch: z.boolean().optional(),
  simulationMode: z.boolean().optional(),
  voiceProvider: z.enum(["ELEVENLABS", "BOLNA"]).optional(),
  onboardingCompleted: z.boolean().optional(),
});

export const PlannedCall = z.object({
  contactId: z.string(),
  mode: z.enum(["ASK", "EXPLAIN"]),
  questionOrTopic: z.string().min(1),
  objective: z.string().min(1),
  firstMessage: z.string().min(1),
  knowledgeBrief: z.string().optional().nullable(),
});

export const PlanOutput = z.object({
  interpretedCommand: z.string(),
  documentSummary: z.string().optional().nullable(),
  unmatchedPeople: z.array(z.string()).default([]),
  plannedCalls: z.array(PlannedCall),
});
export type PlanOutputT = z.infer<typeof PlanOutput>;

export const DispatchBody = z.object({
  batchId: z.string().min(1),
  tasks: z
    .array(
      z.object({
        id: z.string(),
        contactId: z.string().optional(),
        questionOrTopic: z.string().min(1).max(300),
        objective: z.string().min(1).max(3000),
        firstMessage: z.string().min(1).max(600),
        knowledgeBrief: z.string().max(8000).optional().nullable(),
      }),
    )
    .optional(),
  removeTaskIds: z.array(z.string()).optional(),
});

export const TranscriptTurn = z.object({
  role: z.enum(["agent", "user"]),
  message: z.string(),
  time_in_call_secs: z.number().optional(),
});
export type TranscriptTurnT = z.infer<typeof TranscriptTurn>;

export const ACTIVE = ["QUEUED", "DIALING", "IN_PROGRESS"] as const;
