export type Tone = "gold" | "pink" | "lavender" | "blue" | "mint" | "peach";

export const TONES: Record<Tone, { bg: string; ink: string }> = {
  gold: { bg: "#F4ECDD", ink: "#9A7434" },
  pink: { bg: "#F3DAD6", ink: "#C2503E" },
  lavender: { bg: "#E7D9EC", ink: "#7B3F9E" },
  blue: { bg: "#D2E2EA", ink: "#2D6A8E" },
  mint: { bg: "#DDEFE8", ink: "#3D7A5D" },
  peach: { bg: "#F7E4D3", ink: "#D3702F" },
};

/** Ring palette used by the WebGL bowl (purple, green, blue, orange, gold). */
export const RING_COLORS = ["#8E44C9", "#2E9E6A", "#2B7BC0", "#F07B2E", "#E0524A"];

export type Scene =
  | { kind: "title"; lines: string[]; tone: Tone; say: string }
  | { kind: "line"; text: string; tone: Tone };

/**
 * The opening story. `text` supports **bold** for the key word.
 * Narration reads the same words that appear on screen.
 */
export const STORY: Scene[] = [
  { kind: "title", lines: ["Your voice,", "in many", "rooms"], tone: "blue", say: "Agent11. Your voice, in many rooms." },
  { kind: "line", text: "Every day, you make **dozens** of small calls.", tone: "pink" },
  { kind: "line", text: "Asking what's for dinner. Checking the **evening plan.**", tone: "lavender" },
  { kind: "line", text: "Explaining the same document, **again.**", tone: "mint" },
  { kind: "line", text: "Your time is the **one thing** you can't buy back.", tone: "peach" },
  { kind: "line", text: "So we built a voice that **sounds like you.**", tone: "blue" },
  { kind: "line", text: "Speak one sentence. It calls **everyone,** at once.", tone: "pink" },
  { kind: "line", text: "And brings back only the **answers.**", tone: "lavender" },
  { kind: "line", text: "Meet your **Inner Circle.**", tone: "mint" },
];

export type AvatarKind = "founder" | "mother" | "assistant" | "father" | "advisor";

export type Chapter = {
  n: string;
  id: string;
  title: string;
  tone: Tone;
  avatar: AvatarKind;
  person: string;
  lede: string;
  say: string;
};

export const CHAPTERS: Chapter[] = [
  {
    n: "01",
    id: "speak",
    title: "Speak",
    tone: "gold",
    avatar: "founder",
    person: "You",
    lede: "Hold to speak, or type. Hindi, English or Hinglish. One sentence is enough.",
    say: "Chapter one. Speak. Hold to speak, or type, in Hindi, English or Hinglish. One sentence is enough.",
  },
  {
    n: "02",
    id: "inner-circle",
    title: "Inner Circle",
    tone: "pink",
    avatar: "mother",
    person: "Mother",
    lede: "Mummy, Maa, Mom. Agent11 knows who you mean, and how they like to be spoken to.",
    say: "Chapter two. Your Inner Circle. Mummy, Maa, or Mom. Agent11 knows who you mean, and how they like to be spoken to.",
  },
  {
    n: "03",
    id: "dispatch",
    title: "Dispatch",
    tone: "lavender",
    avatar: "assistant",
    person: "Executive Assistant",
    lede: "Every request becomes its own call. All of them dial at the same moment, in your voice.",
    say: "Chapter three. Dispatch. Every request becomes its own call, and all of them dial at the same moment, in your voice.",
  },
  {
    n: "04",
    id: "explain",
    title: "Explain",
    tone: "blue",
    avatar: "father",
    person: "Father",
    lede: "Attach a document. Agent11 turns it into a simple spoken brief, and walks Papa through it.",
    say: "Chapter four. Explain. Attach a document. Agent11 turns it into a simple spoken brief, and walks Papa through it, patiently.",
  },
  {
    n: "05",
    id: "distill",
    title: "Distill",
    tone: "mint",
    avatar: "advisor",
    person: "Chartered Accountant",
    lede: "When the call ends, you get the answer in a sentence. The transcript stays folded away.",
    say: "Chapter five. Distill. When the call ends, you get the answer in a single sentence. The transcript stays folded away.",
  },
];

export function plain(text: string) {
  return text.replace(/\*\*/g, "");
}

/** Split "a **b c** d" into tokens with a bold flag, word by word. */
export function tokens(text: string) {
  const out: { w: string; b: boolean }[] = [];
  text.split(/(\*\*[^*]+\*\*)/g).forEach((part) => {
    if (!part) return;
    const bold = part.startsWith("**");
    part
      .replace(/\*\*/g, "")
      .split(" ")
      .filter(Boolean)
      .forEach((w) => out.push({ w, b: bold }));
  });
  return out;
}
