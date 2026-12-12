// Landing-page palette, reused by the Command Center.
export const TONE_COUNT = 6;

/** Stable pastel tone (0–5) for a person, so each face keeps its colour everywhere. */
export function toneOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % TONE_COUNT;
}

/** Each screen gets one of the story's chapter tones. */
export function pageTone(path: string | null): string {
  if (!path) return "gold";
  if (path.startsWith("/briefings")) return "blue";
  if (path.startsWith("/insights")) return "mint";
  if (path.startsWith("/contacts")) return "lavender";
  if (path.startsWith("/setup")) return "peach";
  return "gold";
}
