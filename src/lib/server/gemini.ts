import "server-only";
import { GoogleGenAI, Type, type Part } from "@google/genai";
import type { Contact, UserProfile } from "@prisma/client";
import { z } from "zod";
import { env } from "./env";
import { PlanOutput, TranscriptTurn, type PlanOutputT, type TranscriptTurnT } from "../validators";

const MODEL = "gemini-2.5-flash";

function client() {
  const key = env.gemini();
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  return new GoogleGenAI({ apiKey: key });
}

async function json<T>(schema: z.ZodType<T>, parts: Part[], system: string, responseSchema: object): Promise<T> {
  const res = await client().models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts }],
    config: { systemInstruction: system, responseMimeType: "application/json", responseSchema, temperature: 0.4 },
  });
  const text = res.text ?? "";
  return schema.parse(JSON.parse(text));
}

export function directory(contacts: Contact[]) {
  return contacts.map((c) => ({
    id: c.id,
    name: c.name,
    role: c.role,
    aliases: c.aliases,
    preferredLanguage: c.preferredLanguage,
    toneNotes: c.toneNotes,
    contextNotes: c.contextNotes,
  }));
}

const planSchema = {
  type: Type.OBJECT,
  properties: {
    interpretedCommand: { type: Type.STRING, description: "The command as understood, transcribed in its original language if spoken." },
    documentSummary: { type: Type.STRING, nullable: true, description: "Spoken Teaching Brief of the attached document, if any." },
    unmatchedPeople: { type: Type.ARRAY, items: { type: Type.STRING } },
    plannedCalls: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          contactId: { type: Type.STRING },
          mode: { type: Type.STRING, enum: ["ASK", "EXPLAIN"] },
          questionOrTopic: { type: Type.STRING },
          objective: { type: Type.STRING },
          firstMessage: { type: Type.STRING },
          knowledgeBrief: { type: Type.STRING, nullable: true },
        },
        required: ["contactId", "mode", "questionOrTopic", "objective", "firstMessage"],
      },
    },
  },
  required: ["interpretedCommand", "unmatchedPeople", "plannedCalls"],
};

export async function planWithGemini(args: {
  profile: UserProfile;
  contacts: Contact[];
  text?: string;
  audio?: { mime: string; data: string };
  document?: { mime: string; name: string; data: string };
  selectedContacts: Contact[];
}): Promise<PlanOutputT> {
  const { profile, contacts, text, audio, document, selectedContacts } = args;
  const disclosure = profile.transparentDisclosure
    ? `The opening line must clearly say this is ${profile.fullName}'s AI assistant calling on their behalf, in their voice.`
    : `Speak warmly on behalf of ${profile.fullName}.`;

  const system = `You are the planning brain of Agent11, an executive AI voice proxy for ${profile.fullName}.
The owner gives one command (spoken or typed, English, Hindi or Hinglish). Turn it into outbound phone calls to people in their directory.

Rules:
1. If audio is attached, transcribe it accurately (keep Hinglish as spoken) and use it as the command.
2. Resolve every person mentioned to an exact contactId from the directory using name, role and aliases ("mummy" -> Mother, "my lawyer" -> Legal Counsel, "CFO" -> CFO). Never invent ids. People you cannot resolve go in unmatchedPeople.
3. One call per contact. Merge multiple requests for the same person into one call.
4. questionOrTopic: one clean line for the dashboard. objective: detailed instructions for the voice agent (what to ask, what follow-ups to clarify, what to confirm).
5. firstMessage: natural, warm opening line in the contact's preferredLanguage, respecting their toneNotes (e.g. "Aap" for elders). ${disclosure} Keep it under 30 words.
6. If a document is attached and the owner wants it explained, use mode EXPLAIN and write knowledgeBrief as a Spoken Teaching Brief with these headings:
   Core Takeaway (2 simple sentences)
   3 Simple Analogies (tailored to the recipient's role and language)
   Key Details to Cover (3-5 short spoken points)
   Likely Questions & Simple Answers
   Never paste raw paragraphs from the document. Also put the brief in documentSummary.
7. If the command names nobody but selected contacts are provided, address the selected contacts.
8. Professional contacts (lawyer, CFO, team) get crisp, specific questions. Family gets warmth and patience.`;

  const parts: Part[] = [
    { text: `DIRECTORY:\n${JSON.stringify(directory(contacts))}` },
    { text: `SELECTED CONTACTS (use if the command names nobody): ${JSON.stringify(selectedContacts.map((c) => c.id))}` },
  ];
  if (text) parts.push({ text: `TYPED COMMAND: ${text}` });
  if (audio) parts.push({ text: "SPOKEN COMMAND (audio):" }, { inlineData: { mimeType: audio.mime, data: audio.data } });
  if (document) parts.push({ text: `ATTACHED DOCUMENT: ${document.name}` }, { inlineData: { mimeType: document.mime, data: document.data } });

  const out = await json(PlanOutput, parts, system, planSchema);
  const ids = new Set(contacts.map((c) => c.id));
  out.plannedCalls = out.plannedCalls.filter((c) => ids.has(c.contactId));
  return out;
}

/** Fast extraction pass when ElevenLabs gives no summary. */
export async function extractAnswer(args: { question: string; mode: string; transcript: TranscriptTurnT[] }) {
  const schema = z.object({ answer: z.string(), success: z.boolean() });
  return json(
    schema,
    [{ text: `MODE: ${args.mode}\nQUESTION / TOPIC: ${args.question}\nTRANSCRIPT:\n${args.transcript.map((t) => `${t.role}: ${t.message}`).join("\n")}` }],
    "Distil the phone call into a crisp 1-3 sentence answer for a busy executive. For ASK calls give the exact answer received; for EXPLAIN calls confirm what was understood and any questions raised. success = whether the objective was met.",
    { type: Type.OBJECT, properties: { answer: { type: Type.STRING }, success: { type: Type.BOOLEAN } }, required: ["answer", "success"] },
  );
}

/** Hyper-realistic simulated call for Simulation Mode. */
export async function simulateWithGemini(args: { owner: string; contact: Contact; mode: string; objective: string; firstMessage: string; knowledgeBrief?: string | null }) {
  const schema = z.object({ transcript: z.array(TranscriptTurn).min(2), extractedAnswer: z.string(), durationSecs: z.number() });
  return json(
    schema,
    [
      {
        text: `Owner: ${args.owner}
Recipient: ${args.contact.name} (${args.contact.role}), language ${args.contact.preferredLanguage}, tone: ${args.contact.toneNotes ?? "polite"}; context: ${args.contact.contextNotes ?? "none"}
Mode: ${args.mode}
Objective: ${args.objective}
Opening line: ${args.firstMessage}
Knowledge brief: ${args.knowledgeBrief ?? "None"}`,
      },
    ],
    `Write a realistic 4-6 turn phone call between Agent11 (role "agent") and the recipient (role "user"), starting with the opening line. Use the recipient's language naturally (Hinglish if Hinglish). The recipient gives a specific, plausible answer with concrete details (dates, numbers, dishes, reasons). Include time_in_call_secs increasing per turn. extractedAnswer: 1-3 crisp sentences for the executive dashboard. durationSecs: total call length (40-160).`,
    {
      type: Type.OBJECT,
      properties: {
        transcript: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: { role: { type: Type.STRING, enum: ["agent", "user"] }, message: { type: Type.STRING }, time_in_call_secs: { type: Type.NUMBER } },
            required: ["role", "message"],
          },
        },
        extractedAnswer: { type: Type.STRING },
        durationSecs: { type: Type.NUMBER },
      },
      required: ["transcript", "extractedAnswer", "durationSecs"],
    },
  );
}
