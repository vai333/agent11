import "server-only";
import { GoogleGenAI, Type, type Part } from "@google/genai";
import type { Contact, UserProfile } from "@prisma/client";
import { z } from "zod";
import { env } from "./env";
import { PlanOutput, TranscriptTurn, type PlanOutputT, type TranscriptTurnT } from "../validators";
import type { Brief } from "../brief";

const MODEL = "gemini-2.5-flash";

function client() {
  const key = env.gemini();
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  return new GoogleGenAI({ apiKey: key });
}

/* ---------------- OpenRouter (Gemini 2.5 Flash through one key) ---------------- */

/** Override with OPENROUTER_MODEL if OpenRouter retires this slug (check openrouter.ai/models). */
const OR_MODEL = process.env.OPENROUTER_MODEL || "google/gemini-3.7-flash";

/** Google's Type-enum schema -> standard JSON Schema (all properties required; nullable ones accept null). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toJsonSchema(s: any): any {
  if (!s || typeof s !== "object") return s;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any = {};
  const t = typeof s.type === "string" ? s.type.toLowerCase() : s.type;
  if (t) out.type = s.nullable ? [t, "null"] : t;
  if (s.description) out.description = s.description;
  if (s.enum) out.enum = s.nullable ? [...s.enum, null] : s.enum;
  if (t === "object") {
    const props = s.properties ?? {};
    out.properties = Object.fromEntries(Object.entries(props).map(([k, v]) => [k, toJsonSchema(v)]));
    out.required = Object.keys(props);
    out.additionalProperties = false;
  }
  if (t === "array") out.items = toJsonSchema(s.items);
  return out;
}

const AUDIO_FORMAT = (mime: string) => (/wav/.test(mime) ? "wav" : /mp3|mpeg/.test(mime) ? "mp3" : /aac/.test(mime) ? "aac" : /ogg/.test(mime) ? "ogg" : /flac/.test(mime) ? "flac" : /mp4|m4a/.test(mime) ? "m4a" : "wav");

function toOpenRouterContent(parts: Part[]) {
  const out: Record<string, unknown>[] = [];
  for (const p of parts) {
    if (p.text) out.push({ type: "text", text: p.text });
    else if (p.inlineData?.data) {
      const mime = p.inlineData.mimeType ?? "";
      const data = p.inlineData.data;
      if (mime.startsWith("audio/")) out.push({ type: "input_audio", input_audio: { data, format: AUDIO_FORMAT(mime) } });
      else if (mime === "application/pdf") out.push({ type: "file", file: { filename: "document.pdf", file_data: `data:application/pdf;base64,${data}` } });
      else out.push({ type: "text", text: Buffer.from(data, "base64").toString("utf8").slice(0, 60000) });
    }
  }
  return out;
}

async function viaOpenRouter(parts: Part[], system: string, responseSchema: object): Promise<string> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.openrouter()}`,
      "Content-Type": "application/json",
      "HTTP-Referer": env.appUrl(),
      "X-Title": "Agent11",
    },
    body: JSON.stringify({
      model: OR_MODEL,
      temperature: 0.3,
      max_tokens: 8000,
      reasoning: { effort: "low" }, // far lower latency; these tasks do not need deep reasoning
      messages: [
        { role: "system", content: system },
        { role: "user", content: toOpenRouterContent(parts) },
      ],
      response_format: { type: "json_schema", json_schema: { name: "agent11", strict: true, schema: toJsonSchema(responseSchema) } },
    }),
  });
  const body = await res.text();
  if (!res.ok) {
    let msg = body;
    try {
      msg = JSON.parse(body)?.error?.message ?? body;
    } catch {}
    throw new Error(`OpenRouter ${res.status}: ${String(msg).slice(0, 240)}`);
  }
  const j = JSON.parse(body);
  const text = j?.choices?.[0]?.message?.content;
  if (!text) throw new Error(`OpenRouter returned no content (${j?.choices?.[0]?.finish_reason ?? "unknown"})`);
  return text as string;
}

async function viaGoogle(parts: Part[], system: string, responseSchema: object): Promise<string> {
  const res = await client().models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts }],
    config: { systemInstruction: system, responseMimeType: "application/json", responseSchema, temperature: 0.4 },
  });
  return res.text ?? "";
}

const stripFence = (t: string) => t.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");

async function json<T>(schema: z.ZodType<T>, parts: Part[], system: string, responseSchema: object): Promise<T> {
  const text = env.ai() === "google" ? await viaGoogle(parts, system, responseSchema) : await viaOpenRouter(parts, system, responseSchema);
  return schema.parse(JSON.parse(stripFence(text)));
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
  /** The text came from speech recognition, so names and words may be mis-heard. */
  dictated?: boolean;
}): Promise<PlanOutputT> {
  const { profile, contacts, text, audio, document, selectedContacts, dictated } = args;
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
  if (text) parts.push({ text: dictated ? `DICTATED COMMAND (speech recognition output; it may mis-hear names and Hindi/English words. Correct them using the directory, e.g. "Abhinov" -> Abhinav, "the CFO" -> the CFO contact): ${text}` : `TYPED COMMAND: ${text}` });
  if (audio) parts.push({ text: "SPOKEN COMMAND (audio):" }, { inlineData: { mimeType: audio.mime, data: audio.data } });
  if (document) parts.push({ text: `ATTACHED DOCUMENT: ${document.name}` }, { inlineData: { mimeType: document.mime, data: document.data } });

  const out = await json(PlanOutput, parts, system, planSchema);
  const ids = new Set(contacts.map((c) => c.id));
  out.plannedCalls = out.plannedCalls.filter((c) => ids.has(c.contactId));
  return out;
}

const BriefOut = z.object({ headline: z.string(), points: z.array(z.string()).max(4), action: z.string().nullable().optional() });

/** Terse, structured notes from a finished call: a few-word headline, up to 3 short points, optional action. */
export async function summarizeCall(args: { owner: string; contactName: string; mode: string; question: string; transcript: TranscriptTurnT[] }): Promise<Brief> {
  const first = args.contactName.split(" ")[0];
  const out = await json(
    BriefOut,
    [{ text: `OWNER: ${args.owner}\nPERSON CALLED: ${args.contactName}\nMODE: ${args.mode}\nWHAT WAS ASKED / EXPLAINED: ${args.question}\nTRANSCRIPT (Agent = Agent11, Person = ${first}):\n${args.transcript.map((t) => `${t.role === "agent" ? "Agent" : "Person"}: ${t.message}`).join("\n")}` }],
    `You write terse call notes for a busy executive. Style: crisp fragments, NOT full sentences. Never write "The conversation was...", "The assistant...", or "the user"; call the person by first name (${first}) if you must name them.
- headline: the answer in 2-8 words ("Dinner at 8:30", "Outage cost ~38L", "Understood, asked about control"). If there was no useful answer: "No clear answer".
- points: 0-3 short bullets (max 10 words each). Include exact numbers, dates, names, reasons. Skip pleasantries and anything already in the headline. For EXPLAIN calls: how they reacted and any questions they raised.
- action: a short task for ${args.owner} only if one is needed (a decision, a callback, a missing item); otherwise null.`,
    {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING },
        points: { type: Type.ARRAY, items: { type: Type.STRING } },
        action: { type: Type.STRING, nullable: true },
      },
      required: ["headline", "points", "action"],
    },
  );
  return { headline: out.headline.trim(), points: out.points.map((p) => p.trim()).filter(Boolean).slice(0, 3), action: out.action?.trim() || null };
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
