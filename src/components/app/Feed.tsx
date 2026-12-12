"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api, isActive, mmss, STATUS, when, type Batch, type Task } from "@/lib/client";

const FILTERS = [
  { key: "all", label: "All", q: "" },
  { key: "active", label: "In progress", q: "?status=QUEUED,DIALING,IN_PROGRESS" },
  { key: "answered", label: "Answered", q: "?status=COMPLETED" },
];

const initials = (n: string) => n.split(" ").map((p) => p[0]).slice(0, 2).join("");

function Transcript({ turns }: { turns: Task["transcriptJson"] }) {
  if (!turns?.length) return <p className="muted small">No transcript yet.</p>;
  return (
    <div className="transcript">
      {turns.map((t, i) => (
        <div key={i} className={`bubble ${t.role}`}>
          <small>
            {t.role === "agent" ? "Agent11" : "Them"}
            {t.time_in_call_secs != null && ` · ${mmss(t.time_in_call_secs)}`}
          </small>
          {t.message}
        </div>
      ))}
    </div>
  );
}

function Card({ t, onChange, docName }: { t: Task; onChange: () => void; docName?: string | null }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"" | "sync" | "retry">("");
  const st = STATUS[t.status] ?? { label: t.status, tone: "idle" };

  const act = async (kind: "sync" | "retry") => {
    setBusy(kind);
    try {
      await api(`/api/tasks/${t.id}/${kind}`, { method: "POST" });
      toast.success(kind === "sync" ? "Updated" : `Calling ${t.contact.name.split(" ")[0]} again`);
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
        <span className="avatar">{initials(t.contact.name)}</span>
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
        <b>{t.mode === "EXPLAIN" ? "Explain:" : "Asked:"}</b> {t.questionOrTopic}
        {docName && t.mode === "EXPLAIN" && ` (${docName})`}
      </p>

      {t.extractedAnswer ? (
        <p className="ans-a">{t.extractedAnswer}</p>
      ) : t.errorMessage ? (
        <p className="ans-a err">{t.errorMessage}</p>
      ) : (
        <p className="ans-a wait">
          <span className="dots"><i /><i /><i /></span>
          {isActive(t.status) ? "Waiting for the answer…" : "No answer yet."}
        </p>
      )}

      <div className="ans-foot">
        <span>{t.durationSecs != null ? `${mmss(t.durationSecs)} · ` : ""}{when(t.createdAt)}{t.isSimulated ? " · simulated" : ""}</span>
        <span className="grow" />
        {t.transcriptJson?.length ? (
          <button className="btn ghost sm" onClick={() => setOpen((o) => !o)}>
            {open ? "Hide transcript" : "Transcript"}
          </button>
        ) : null}
        {isActive(t.status) && !t.isSimulated && (
          <button className="btn ghost sm" onClick={() => act("sync")} disabled={!!busy} title="Fetch the latest result from ElevenLabs">
            {busy === "sync" ? "Checking…" : "Refresh"}
          </button>
        )}
        {!isActive(t.status) && (
          <button className="btn ghost sm" onClick={() => act("retry")} disabled={!!busy}>
            {busy === "retry" ? "Calling…" : "Call again"}
          </button>
        )}
      </div>
      {open && <Transcript turns={t.transcriptJson} />}
    </article>
  );
}

export default function Feed({ compact = false, refreshKey = 0 }: { compact?: boolean; refreshKey?: number }) {
  const [filter, setFilter] = useState("all");
  const [batches, setBatches] = useState<Batch[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const q = FILTERS.find((f) => f.key === filter)?.q ?? "";
      const d = await api<{ batches: Batch[] }>(`/api/tasks${q}`);
      setBatches(compact ? d.batches.slice(0, 3) : d.batches);
      return d.batches.some((b) => b.tasks.some((t) => isActive(t.status)));
    } catch {
      return false;
    }
  }, [filter, compact]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const active = await load();
      if (!alive) return;
      timer.current = setTimeout(tick, active ? 4000 : 15000);
    };
    void tick();
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load, refreshKey]);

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
            {activeCount > 0 && <p className="muted small">{activeCount} {activeCount === 1 ? "call" : "calls"} in progress</p>}
          </>
        )}
      </div>

      {batches === null ? (
        <div className="skeleton" />
      ) : !batches.length ? (
        <div className="empty">
          <p className="h3">No answers yet</p>
          <p className="muted">Give Agent11 a command above. Each answer appears here as soon as the call ends.</p>
        </div>
      ) : (
        batches.map((b) => (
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
