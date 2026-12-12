import script from "./script.json";
import timings from "./timings.json";

export type Tone = "gold" | "pink" | "lavender" | "blue" | "mint" | "peach" | "ink";

export const TONES: Record<Tone, { bg: string; ink: string }> = {
  gold: { bg: "#F4ECDD", ink: "#9A7434" },
  pink: { bg: "#F3DAD6", ink: "#C2503E" },
  lavender: { bg: "#E7D9EC", ink: "#7B3F9E" },
  blue: { bg: "#D2E2EA", ink: "#2D6A8E" },
  mint: { bg: "#DDEFE8", ink: "#3D7A5D" },
  peach: { bg: "#F7E4D3", ink: "#C9652A" },
  ink: { bg: "#141311", ink: "#F4ECDD" },
};

/** Ring palette used by the WebGL bowl (purple, green, blue, orange, red). */
export const RING_COLORS = ["#8E44C9", "#2E9E6A", "#2B7BC0", "#F07B2E", "#E0524A"];

export type Scene = {
  id: string;
  kind: "title" | "line" | "quote";
  tone: Tone;
  text?: string;
  lines?: string[];
  sub?: string;
  flash?: string[];
  say?: string;
  voice: "narrator" | "client";
};

export const STORY = script.story as Scene[];

/** Per-clip word timings: [start, end, word] in seconds. */
export const TIMINGS = timings as unknown as Record<string, [number, number, string][]>;

export type AvatarKind = "founder" | "lawyer" | "cfo" | "father" | "marketing";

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

export const CHAPTERS = script.chapters as Chapter[];

export const storyAudio = (s: Scene) => `/audio/${s.id}.mp3`;
export const chapterAudio = (c: Chapter) => `/audio/ch-${c.id}.mp3`;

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
