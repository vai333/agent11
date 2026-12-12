/** Crisp, structured call result shown on answer cards. Shared by server and client. */
export type Brief = {
  /** The answer in a few words, e.g. "Dinner at 8:30" */
  headline: string;
  /** 0-3 terse points, no full sentences needed */
  points: string[];
  /** Something the owner must do, if any */
  action?: string | null;
};

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

/** No-AI fallback: terse notes from what the person actually said. */
export function quickBrief(turns: { role: string; message: string }[], fallback = ""): Brief {
  const said = turns.filter((t) => t.role === "user").map((t) => t.message.trim()).filter((m) => m.length > 2);
  if (!said.length) return { headline: clip(fallback, 70) || "No answer given", points: [] };
  const [first, ...rest] = said;
  return { headline: clip(first, 70), points: rest.slice(0, 2).map((m) => clip(m, 80)) };
}

/** Turn a briefly-written plain answer (older records, simulations) into the structured shape. */
export function briefFromText(text: string): Brief {
  const parts = text
    .split(/(?<=[.;!?])\s+|\n+/)
    .map((p) => p.replace(/^[•\-\s]+/, "").trim())
    .filter(Boolean);
  return { headline: clip(parts[0] ?? text, 70), points: parts.slice(1, 4).map((p) => clip(p, 80)) };
}

export function readBrief(json: unknown, fallbackText?: string | null): Brief | null {
  if (json && typeof json === "object" && typeof (json as Brief).headline === "string") {
    const b = json as Brief;
    return { headline: b.headline, points: Array.isArray(b.points) ? b.points.filter((x) => typeof x === "string") : [], action: b.action ?? null };
  }
  return fallbackText ? briefFromText(fallbackText) : null;
}
