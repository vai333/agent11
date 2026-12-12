import "server-only";
import type { Contact, UserProfile } from "@prisma/client";
import type { PlanOutputT, TranscriptTurnT } from "../validators";

/**
 * Rule-based planner + simulator used when GEMINI_API_KEY is not configured,
 * so the full flow can be demoed with zero setup. Gemini replaces both when a key is present.
 */

const ROLE_WORDS: [RegExp, RegExp][] = [
  [/\b(lawyer|advocate|counsel|legal)\b/i, /legal|counsel|lawyer|advocate/i],
  [/\b(cfo|finance|financial)\b/i, /cfo|finance/i],
  [/\b(ceo)\b/i, /ceo/i],
  [/\b(coo|operations|ops)\b/i, /coo|operation|ops/i],
  [/\b(marketing|cmo|sales)\b/i, /marketing|cmo|sales/i],
  [/\b(ca|accountant|chartered)\b/i, /accountant|\bca\b|chartered/i],
  [/\b(ea|assistant|pa|secretary)\b/i, /assistant|\bea\b|secretary/i],
  [/\b(mom|mummy|mumma|maa|mother|ammi)\b/i, /mother|mom/i],
  [/\b(dad|papa|pita ?ji|father|abbu|pitaji)\b/i, /father|dad/i],
  [/\b(brother|bhai|bhaiya)\b/i, /brother/i],
  [/\b(sister|didi|behen)\b/i, /sister/i],
  [/\b(wife|husband|spouse)\b/i, /wife|husband|spouse/i],
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function mentions(segment: string, c: Contact) {
  const names = [c.name, c.name.split(" ")[0], ...c.aliases].filter((n) => n.length > 1);
  if (names.some((n) => new RegExp(`\\b${esc(n)}\\b`, "i").test(segment))) return true;
  return ROLE_WORDS.some(([said, role]) => said.test(segment) && role.test(c.role));
}

const FAMILY = /mother|father|brother|sister|wife|husband|son|daughter|uncle|aunt|grand/i;

function address(c: Contact) {
  if (/mother/i.test(c.role)) return c.aliases[0] ? `${c.aliases[0]}` : "Maa";
  if (/father/i.test(c.role)) return c.aliases[0] ? `${c.aliases[0]}` : "Papa";
  const first = c.name.split(" ")[0];
  return c.preferredLanguage === "English" ? first : `${first} ji`;
}

export function openingLine(owner: string, c: Contact, disclosure: boolean, mode: "ASK" | "EXPLAIN") {
  const a = address(c);
  const who = disclosure ? `${owner} ka AI assistant, unki awaaz mein` : `${owner} ki taraf se`;
  const whoEn = disclosure ? `${owner}'s AI assistant, calling on their behalf in their voice` : `calling on behalf of ${owner}`;
  if (c.preferredLanguage === "Hindi")
    return mode === "EXPLAIN"
      ? `Namaste ${a}, main ${who} bol raha hoon. Aapko ek zaroori cheez aaram se samjhani thi, do minute hain?`
      : `Namaste ${a}, main ${who} bol raha hoon. Aapse ek chhoti si baat poochni thi.`;
  if (c.preferredLanguage === "Hinglish")
    return mode === "EXPLAIN"
      ? `Hi ${a}, main ${who} bol raha hoon. Ek document simple tareeke se explain karna tha, do minute milenge?`
      : `${FAMILY.test(c.role) ? "Namaste" : "Hi"} ${a}, main ${who} bol raha hoon. Ek quick update chahiye tha, abhi baat ho sakti hai?`;
  return mode === "EXPLAIN"
    ? `Hi ${a}, this is ${whoEn}. I'd like to walk you through a short document. Do you have two minutes?`
    : `Hi ${a}, this is ${whoEn}. Do you have a quick minute for an update?`;
}

function clean(segment: string) {
  return segment
    .replace(/^\s*(please|pls|kindly|can you|could you|i want( you)? to|i need( you)? to)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (m) => m.toUpperCase());
}

/** Condense a spoken request into a dashboard question: "ask the CFO about X" -> "X". */
function topicOf(segments: string[]) {
  const parts = segments
    .map((seg) =>
      clean(seg)
        .replace(/^(also|and|then|aur|phir)\s+/i, "")
        .replace(/^(please\s+)?(call|phone|ring|contact|dial)\s+[^.;]*$/i, "")
        .replace(/^(please\s+)?(call|phone|ring|contact|dial)\s+[^.;]*?\s+(and\s+)?(?=(ask|get|find|check|talk|tell|have)\b)/i, "")
        .replace(/^(ask|check with|talk to|speak to|speak with|talk with)\s+(the\s+|my\s+|our\s+)?[\w' ]{0,30}?\s+(?=(why|what|when|where|how|whether|if|about|for|regarding)\b)/i, "")
        .replace(/^(about|regarding)\s+/i, "")
        .replace(/^(get|find out|check)\s+/i, "")
        .replace(/^(tell|ask)\s+(him|her|them)\s+to\s+/i, "")
        .replace(/[.;,\s]+$/, "")
        .trim(),
    )
    .filter(Boolean)
    .map((x) => x.replace(/^./, (m) => m.toUpperCase()));
  return parts.join("; ") || clean(segments.join(". "));
}

function briefFromText(text: string, name: string) {
  const sentences = text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter((s) => s.length > 30).slice(0, 6);
  if (!sentences.length) return `Core Takeaway: ${name} needs a simple walkthrough.\nKey Details to Cover: go section by section, check understanding after each.`;
  return [
    `Core Takeaway: ${sentences.slice(0, 2).join(" ")}`,
    `Key Details to Cover:\n${sentences.slice(2, 6).map((s) => `- ${s}`).join("\n") || "- Walk through the main points slowly."}`,
    `Likely Questions & Simple Answers:\n- "What does this mean for us?" Explain the main impact in one line.\n- "Do I need to do anything?" Say you will confirm with the owner.`,
  ].join("\n\n");
}

export function fallbackPlan(args: {
  profile: UserProfile;
  contacts: Contact[];
  text: string;
  selectedContacts: Contact[];
  document?: { name: string; text?: string };
}): PlanOutputT {
  const { profile, contacts, text, selectedContacts, document } = args;
  const owner = profile.fullName;
  const segments = text
    .split(/(?:\.\s+|;|\n|,\s*(?:and\s+)?(?=also\b|then\b|ask\b|call\b|tell\b|talk\b)|\s+(?:and also|and then|and|aur|also|then|phir)\s+(?=(?:also\s+)?(?:ask|call|tell|talk|speak|check|get|find|have|explain|brief|confirm|remind|let|update|inform|mummy|papa|my|the|pucho|bolo)\b))/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const byContact = new Map<string, string[]>();
  let lastContacts: string[] = [];
  for (const seg of segments) {
    const hit = contacts.filter((c) => mentions(seg, c)).map((c) => c.id);
    const targets = hit.length ? hit : lastContacts;
    targets.forEach((id) => byContact.set(id, [...(byContact.get(id) ?? []), seg]));
    if (hit.length) lastContacts = hit;
  }
  if (!byContact.size) selectedContacts.forEach((c) => byContact.set(c.id, [text]));

  const wantsExplain = /explain|samjha|brief|walk .* through|teach/i;
  const brief = document ? briefFromText(document.text ?? "", document.name) : null;

  const plannedCalls = [...byContact.entries()].map(([id, segs]) => {
    const c = contacts.find((x) => x.id === id)!;
    const joined = segs.join(". ");
    const mode: "ASK" | "EXPLAIN" = document && (wantsExplain.test(joined) || segs.length === 0) ? "EXPLAIN" : "ASK";
    const topic = mode === "EXPLAIN" ? `Explain ${document!.name} simply` : topicOf(segs);
    const family = FAMILY.test(c.role);
    return {
      contactId: id,
      mode,
      questionOrTopic: topic.length > 140 ? `${topic.slice(0, 137)}…` : topic,
      objective:
        mode === "EXPLAIN"
          ? `Explain the attached document (${document!.name}) to ${c.name} in ${c.preferredLanguage}, in 2-3 short chunks using the knowledge brief. Check understanding after each chunk and answer follow-ups simply.`
          : `On behalf of ${owner}: ${clean(joined)}. Get a specific answer${family ? "" : " with dates, numbers and next steps"}, clarify anything vague with one follow-up, confirm you'll pass it to ${owner}, and close politely.`,
      firstMessage: openingLine(owner, c, profile.transparentDisclosure, mode),
      knowledgeBrief: mode === "EXPLAIN" ? brief : null,
    };
  });

  const unmatched: string[] = [];
  const named = text.match(/\b(?:call|ask|tell|talk to|speak to)\s+(?:my\s+)?([A-Z][a-z]+)/g) ?? [];
  named.forEach((m) => {
    const who = m.split(/\s+/).pop()!;
    if (!contacts.some((c) => mentions(who, c)) && !/^(My|The|Him|Her|Them)$/.test(who)) unmatched.push(who);
  });

  return {
    interpretedCommand: text,
    documentSummary: brief,
    unmatchedPeople: [...new Set(unmatched)],
    plannedCalls,
  };
}

/* ---------------- scripted simulation ---------------- */

const ANSWERS: [RegExp, string, string][] = [
  [/legal|counsel|lawyer/i, "The hearing has moved to 14 January. Opposing counsel filed their reply on Monday; I'd recommend we open settlement talks before the hearing, and I'll need sign-off by Friday.", "Hearing moved to 14 Jan. Abhinav recommends opening settlement talks first and needs sign-off by Friday."],
  [/cfo|finance/i, "Last week's outage cost us roughly 38 lakh in delayed orders. Root cause was the vendor failover not triggering. The fix ships Monday and we're adding a weekly drill.", "Outage cost ~₹38L in delayed orders; root cause was a failed vendor failover. Fix ships Monday, weekly drills added."],
  [/marketing|cmo|sales/i, "Honestly, the main reason is the ad account got paused for nine days after a billing issue. Sales dropped about 12 percent. We've restored it and restarted campaigns today.", "Sales fell ~12% because the ad account was paused for nine days over billing. Restored; campaigns restart today."],
  [/mother/i, "Aaj rajma chawal aur boondi raita bana hai. Dinner saade aath baje tak. Aur haan, aate hue dahi le aana.", "Rajma chawal with boondi raita tonight; dinner around 8:30. Please pick up curd on the way."],
  [/father/i, "Shaam ko main club jaa raha hoon, saat baje tak wapas aa jaunga. Uske baad free hoon.", "He's at the club this evening and back by 7 pm; free after that."],
];

export function scriptedSimulation(args: { owner: string; contact: Contact; mode: string; questionOrTopic: string; firstMessage: string }) {
  const { contact, mode, firstMessage, questionOrTopic, owner } = args;
  const match = ANSWERS.find(([r]) => r.test(contact.role));
  const hinglish = contact.preferredLanguage !== "English";
  let transcript: TranscriptTurnT[];
  let answer: string;
  if (mode === "EXPLAIN") {
    transcript = [
      { role: "agent", message: firstMessage, time_in_call_secs: 0 },
      { role: "user", message: hinglish ? "Haan haan, bataiye." : "Sure, go ahead.", time_in_call_secs: 6 },
      { role: "agent", message: hinglish ? "Seedhi baat: yeh document ek chhoti si deal ke baare mein hai. Jaise dukaan mein ek bharosemand partner lete hain, waise hi." : "In short, this document is about a small partnership. Think of it like bringing a trusted partner into a family shop.", time_in_call_secs: 14 },
      { role: "user", message: hinglish ? "Accha, toh control humare paas hi rahega?" : "So we keep control?", time_in_call_secs: 31 },
      { role: "agent", message: hinglish ? `Ji haan, control ${owner} ke paas hi rahega. Samajh aaya?` : `Yes, ${owner} keeps control. Does that make sense?`, time_in_call_secs: 38 },
      { role: "user", message: hinglish ? "Haan, samajh gaya. Theek hai." : "Yes, that's clear. Thanks.", time_in_call_secs: 47 },
    ];
    answer = `Explained ${questionOrTopic.replace(/^Explain\s*/i, "")}. ${contact.name.split(" ")[0]} understood the main point and asked whether control stays with you (it does).`;
  } else {
    const [, said, short] = match ?? [null, hinglish ? "Haan, sab theek hai. Main shaam tak update bhej dunga." : "All good on my side. I'll send a written update by this evening.", `${contact.name.split(" ")[0]} says all is on track and will send a written update by this evening.`];
    transcript = [
      { role: "agent", message: firstMessage, time_in_call_secs: 0 },
      { role: "user", message: hinglish ? "Haan, boliye." : "Yes, go ahead.", time_in_call_secs: 5 },
      { role: "agent", message: hinglish ? `${owner} jaanna chahte hain: ${questionOrTopic}` : `${owner} wanted to know: ${questionOrTopic}`, time_in_call_secs: 9 },
      { role: "user", message: said, time_in_call_secs: 18 },
      { role: "agent", message: hinglish ? `Theek hai, main ${owner} ko bata deta hoon. Dhanyavaad!` : `Got it. I'll pass that to ${owner} right away. Thank you.`, time_in_call_secs: 41 },
    ];
    answer = short;
  }
  return { transcript, extractedAnswer: answer, durationSecs: (transcript.at(-1)?.time_in_call_secs ?? 40) + 6 };
}
