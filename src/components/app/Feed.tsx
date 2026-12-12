"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { toneOf } from "@/lib/tone";
import Link from "next/link";
import { toast } from "sonner";
import { api, isActive, mmss, STATUS, when, type Batch, type Task, type Turn } from "@/lib/client";
import { readBrief } from "@/lib/brief";
import { peek, put } from "@/lib/cache";

const FILTERS = [
  { key: "all", label: "All", q: "" },
  { key: "active", label: "In progress", q: "?status=QUEUED,DIALING,IN_PROGRESS" },
  { key: "answered", label: "Answered", q: "?status=COMPLETED" },
];

const initials = (n: string) => n.split(" ").map((p) => p[0]).slice(0, 2).join("");

/** Compact, name-tagged transcript: "Agent11  text" / "Abhay  text". Loaded only when opened. */
function Transcript({ taskId, who }: { taskId: string; who: string }) {
  const [turns, setTurns] = useState<Turn[] | null>(null);
  useEffect(() => {
    api<{ task: { transcriptJson: Turn[] | null } }>(`/api/tasks/${taskId}`)
      .then((d) => setTurns(d.task.transcriptJson ?? []))
      .catch(() => setTurns([]));
  }, [taskId]);
  if (!turns) return <div className="tx"><p className="muted small">Loading…</p></div>;
  if (!turns.length) return <div className="tx"><p className="muted small">No transcript for this call.</p></div>;
  return (
    <div className="tx">
      {turns.map((t, i) => (
        <p key={i}>
          <b className={t.role === "agent" ? "tag-agent" : "tag-them"}>{t.role === "agent" ? "Agent11" : who}</b>
          <span>{t.message}</span>
        </p>
      ))}
    </div>
  );
}

const Card = memo(function Card({ t, onChange, docName }: { t: Task; onChange: () => void; docName?: string | null }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"" | "sync" | "retry">("");
  const st = STATUS[t.status] ?? { label: t.status, tone: "idle" };
  const first = t.contact.name.split(" ")[0];
  const brief = readBrief(t.answerJson, t.extractedAnswer);
  const finished = t.status === "COMPLETED" || t.status === "NO_ANSWER";

  const act = async (kind: "sync" | "retry") => {
    setBusy(kind);
    try {
      await api(`/api/tasks/${t.id}/${kind}`, { method: "POST" });
      toast.success(kind === "sync" ? "Updated" : `Calling ${first} again`);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const label = st.tone === "live" ? (t.status === "IN_PROGRESS" ? "On the call" : "Calling") : st.label;

  return (
    <article className={`ans ${st.tone === "live" ? "live" : ""}`}>
      <div className="ans-head">
        <span className={`avatar t${toneOf(t.contact.name)}`}>{initials(t.contact.name)}</span>
        <div className="who">
          <strong>{t.contact.name}</strong>
          <span>{t.contact.role}</span>
        </div>
        <span className={`status ${st.tone}`}>
          <i />
          {label}
        </span>
      </div>

      <p className="ans-q">
        <b>{t.mode === "EXPLAIN" ? "Explain" : "Asked"}</b>
        {t.questionOrTopic}
        {docName && t.mode === "EXPLAIN" ? ` · ${docName}` : ""}
      </p>

      {brief ? (
        <div className="ans-a">
          <p className="ans-headline">{brief.headline}</p>
          {brief.points.length > 0 && (
            <ul className="ans-points">
              {brief.points.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
          {brief.action && <p className="ans-action">→ {brief.action}</p>}
        </div>
      ) : t.errorMessage ? (
        <p className="ans-a err">{t.errorMessage}</p>
      ) : (
        <p className="ans-a wait">
          <span className="dots"><i /><i /><i /></span>
          {isActive(t.status) ? "Waiting for the answer…" : "No answer yet."}
        </p>
      )}

      <div className="ans-foot">
        <span>
          {t.durationSecs != null ? `${mmss(t.durationSecs)} · ` : ""}
          {when(t.createdAt)}
          {t.isSimulated ? " · simulated" : ""}
        </span>
        <span className="grow" />
        {finished && (
          <button className="btn ghost sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? "Hide transcript" : "Transcript"}
          </button>
        )}
        {isActive(t.status) && !t.isSimulated && (
          <button className="btn ghost sm" onClick={() => act("sync")} disabled={!!busy} title="Fetch the latest result">
            {busy === "sync" ? "Checking…" : "Refresh"}
          </button>
        )}
        {!isActive(t.status) && (
          <button className="btn ghost sm" onClick={() => act("retry")} disabled={!!busy}>
            {busy === "retry" ? "Calling…" : "Call again"}
          </button>
        )}
      </div>
      {open && <Transcript taskId={t.id} who={first} />}
    </article>
  );
});

export default function Feed({ compact = false, refreshKey = 0 }: { compact?: boolean; refreshKey?: number }) {
  const [filter, setFilter] = useState("all");
  const cacheKey = `tasks:${filter}:${compact ? "c" : "f"}`;
  const [batches, setBatches] = useState<Batch[] | null>(() => peek<Batch[]>(cacheKey) ?? null);
  const lastSig = useRef("");

  const load = useCallback(async () => {
    try {
      const q = FILTERS.find((f) => f.key === filter)?.q ?? "";
      const d = await api<{ batches: Batch[] }>(`/api/tasks${q}`);
      const list = compact ? d.batches.slice(0, 3) : d.batches;
      const sig = JSON.stringify(list);
      if (sig !== lastSig.current) {
        // only re-render when something actually changed
        lastSig.current = sig;
        put(cacheKey, list);
        setBatches(list);
      }
      return d.batches.some((b) => b.tasks.some((t) => isActive(t.status)));
    } catch {
      return false;
    }
  }, [filter, compact, cacheKey]);

  useEffect(() => {
    const cached = peek<Batch[]>(cacheKey);
    lastSig.current = cached ? JSON.stringify(cached) : "";
    setBatches(cached ?? null);
  }, [cacheKey]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (!alive) return;
      if (document.hidden) {
        timer = setTimeout(tick, 5000); // paused while the tab is in the background
        return;
      }
      const active = await load();
      if (alive) timer = setTimeout(tick, active ? 3000 : 30000);
    };
    const onVisible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        void tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, refreshKey]);

  // date + name filters (full Briefings view only)
  const [who, setWho] = useState("");
  const [day, setDay] = useState("");
  const names = [...new Set((batches ?? []).flatMap((b) => b.tasks.map((t) => t.contact.name)))].sort();
  const localDay = (iso: string) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const shown =
    compact || (!who && !day)
      ? batches
      : (batches ?? [])
          .filter((b) => !day || localDay(b.createdAt) === day)
          .map((b) => (who ? { ...b, tasks: b.tasks.filter((t) => t.contact.name === who) } : b))
          .filter((b) => b.tasks.length);

  const activeCount = batches?.reduce((n, b) => n + b.tasks.filter((t) => isActive(t.status)).length, 0) ?? 0;

  return (
    <section className={compact ? "feed" : ""} aria-label="Answers">
      <div className="section-head">
        {compact ? (
          <>
            <div>
              <h2 className="h2">Latest answers</h2>
              {activeCount > 0 && <p className="muted small">{activeCount} {activeCount === 1 ? "call" : "calls"} in progress</p>}
            </div>
            <Link href="/briefings" className="btn ghost sm">
              See all →
            </Link>
          </>
        ) : (
          <>
            <div className="segment" role="tablist">
              {FILTERS.map((f) => (
                <button key={f.key} className={filter === f.key ? "on" : ""} onClick={() => setFilter(f.key)} role="tab" aria-selected={filter === f.key}>
                  {f.label}
                </button>
              ))}
            </div>
            <div className="filters">
              <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Filter by person">
                <option value="">Everyone</option>
                {names.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              <input type="date" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Filter by date" />
              {(who || day) && (
                <button className="btn ghost sm" onClick={() => (setWho(""), setDay(""))}>
                  Clear
                </button>
              )}
            </div>
            {activeCount > 0 && <p className="muted small">{activeCount} {activeCount === 1 ? "call" : "calls"} in progress</p>}
          </>
        )}
      </div>

      {batches === null ? (
        <div className="skeleton" />
      ) : !shown?.length && batches.length ? (
        <div className="empty">
          <p className="h3">Nothing matches</p>
          <p className="muted">No answers for that person or date.</p>
        </div>
      ) : !batches.length ? (
        <div className="empty">
          <p className="h3">No answers yet</p>
          <p className="muted">Give Agent11 a command above. Each answer appears here as soon as the call ends.</p>
        </div>
      ) : (
        shown!.map((b) => (
          <div key={b.id} className="batch">
            <div className="batch-head">
              {b.rawCommandText && <p className="batch-cmd">“{b.rawCommandText}”</p>}
              <p className="batch-meta">{when(b.createdAt)}</p>
            </div>
            <div className="ans-list">
              {b.tasks.map((t) => (
                <Card key={t.id} t={t} onChange={() => void load()} docName={b.documentName} />
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
