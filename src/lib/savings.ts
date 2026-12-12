/**
 * Time-saved model. Deliberately simple and shown to the user (see Insights → "How we estimate").
 *
 * Without Agent11, each call would cost you:
 *   the call itself + ~5 min of dialling, waiting, chasing and writing notes
 *   (+5 min to prepare when you have to explain a document).
 * With Agent11, each request costs you ~1 min (say it, read the answers).
 * Calls run in parallel, so one request can replace many sequential calls.
 */
export const ASSUME = { overheadMin: 5, explainPrepMin: 5, yourMinPerRequest: 1 };

export type SavingTask = {
  createdAt: string;
  batchId: string;
  mode: string;
  durationSecs: number | null;
  isSimulated: boolean;
};

export const taskMinutes = (t: SavingTask) =>
  (t.durationSecs ?? 60) / 60 + ASSUME.overheadMin + (t.mode === "EXPLAIN" ? ASSUME.explainPrepMin : 0);

export type Day = {
  key: string;
  date: Date;
  calls: number;
  requests: number;
  without: number;
  with: number;
  saved: number;
  simulated: number;
};

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** One entry per local calendar day, oldest first, ending today. */
export function byDay(tasks: SavingTask[], days: number, now = new Date()): Day[] {
  const out: Day[] = [];
  const index = new Map<string, Day>();
  const batches = new Map<string, Set<string>>();
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const d: Day = { key: dayKey(date), date, calls: 0, requests: 0, without: 0, with: 0, saved: 0, simulated: 0 };
    out.push(d);
    index.set(d.key, d);
    batches.set(d.key, new Set());
  }
  for (const t of tasks) {
    const k = dayKey(new Date(t.createdAt));
    const d = index.get(k);
    if (!d) continue;
    d.calls += 1;
    d.without += taskMinutes(t);
    if (t.isSimulated) d.simulated += 1;
    batches.get(k)!.add(t.batchId);
  }
  for (const d of out) {
    d.requests = batches.get(d.key)!.size;
    d.with = d.requests * ASSUME.yourMinPerRequest;
    d.saved = Math.max(0, d.without - d.with);
  }
  return out;
}

export function totals(days: Day[]) {
  return days.reduce(
    (a, d) => ({
      calls: a.calls + d.calls,
      requests: a.requests + d.requests,
      without: a.without + d.without,
      with: a.with + d.with,
      saved: a.saved + d.saved,
      simulated: a.simulated + d.simulated,
    }),
    { calls: 0, requests: 0, without: 0, with: 0, saved: 0, simulated: 0 },
  );
}

/** 192 -> "3 h 12 min", 42 -> "42 min", 0.4 -> "< 1 min" */
export function fmtDur(min: number) {
  if (min < 0.5) return min <= 0 ? "0 min" : "< 1 min";
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
