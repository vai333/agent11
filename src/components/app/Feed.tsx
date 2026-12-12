"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, isActive, mmss, STATUS, toneOf, when, type Batch, type Task } from "@/lib/client";

const FILTERS = [
  { key: "all", label: "All", q: "" },
  { key: "active", label: "Active", q: "?status=QUEUED,DIALING,IN_PROGRESS" },
  { key: "answered", label: "Answered", q: "?status=COMPLETED" },
  { key: "explain", label: "Explain mode", q: "?mode=EXPLAIN" },
];

function Transcript({ turns }: { turns: Task["transcriptJson"] }) {
  if (!turns?.length) return <p className="muted small">No transcript yet.</p>;
  return (
    <div className="transcript">
      {turns.map((t, i) => (
        <div key={i} className={`bubble ${t.role}`}>
          <span className="mono">
            {t.role === "agent" ? "Agent11" : "Them"} {t.time_in_call_secs != null && `· ${mmss(t.time_in_call_secs)}`}
          </span>
          <p>{t.message}</p>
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
      toast.success(kind === "sync" ? "Status synced" : `Redialing ${t.contact.name.split(" ")[0]}`);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  return (
    <article className={`brief-card tone-${toneOf(t.contact.role)} st-${st.tone}`}>
      <div className="row-between wrap">
        <div className="row-gap">
          <h3 className="display-sm">{t.contact.name}</h3>
          <span className="role-badge">{t.contact.role}</span>
          <span className={`mode mode-${t.mode.toLowerCase()}`}>{t.mode}</span>
        </div>
        <span className={`status-pill ${st.tone}`}>
          <i />
          {st.label}
          {t.isSimulated && <em>sim</em>}
        </span>
      </div>

      <div className="qa-split">
        <div className="qa-asked">
          <span className="mono muted">{t.mode === "EXPLAIN" ? "You assigned" : "You asked"}</span>
          <p>{t.questionOrTopic}</p>
          {docName && t.mode === "EXPLAIN" && <span className="chip file small">📄 {docName}</span>}
        </div>
        <div className={`qa-got ${t.extractedAnswer ? "has" : ""}`}>
          <span className="mono">{t.mode === "EXPLAIN" ? "Outcome" : "Received answer"}</span>
          {t.extractedAnswer ? (
            <p className="answer">{t.extractedAnswer}</p>
          ) : t.errorMessage ? (
            <p className="err">{t.errorMessage}</p>
          ) : isActive(t.status) ? (
            <p className="waiting">
              <span className="dots"><i /><i /><i /></span> {t.status === "IN_PROGRESS" ? "In conversation" : "Ringing"}
            </p>
          ) : (
            <p className="muted">Waiting for the call result.</p>
          )}
        </div>
      </div>

      <div className="card-foot">
        <span className="mono">{mmss(t.durationSecs)}</span>
        <span className="mono muted">{when(t.createdAt)}</span>
        <span className="grow" />
        <button className="link-btn" onClick={() => setOpen((o) => !o)}>
          {open ? "Hide transcript" : "View transcript"}
        </button>
        {(isActive(t.status) || t.status === "COMPLETED") && !t.isSimulated && (
          <button className="link-btn" onClick={() => act("sync")} disabled={!!busy}>
            {busy === "sync" ? "Syncing…" : "Sync status"}
          </button>
        )}
        {isActive(t.status) && t.isSimulated && (
          <button className="link-btn" onClick={() => act("sync")} disabled={!!busy}>
            {busy === "sync" ? "Syncing…" : "Sync status"}
          </button>
        )}
        {!isActive(t.status) && (
          <button className="link-btn" onClick={() => act("retry")} disabled={!!busy}>
            {busy === "retry" ? "Dialing…" : "Redial"}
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
      setBatches(compact ? d.batches.slice(0, 4) : d.batches);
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
    <section className="feed">
      <div className="feed-head">
        <div>
          <p className="eyebrow">{activeCount ? `${activeCount} call${activeCount > 1 ? "s" : ""} in flight` : "Live intelligence"}</p>
          <h2 className="display h-md">{compact ? "Latest briefings" : "Briefings"}</h2>
        </div>
        {!compact && (
          <div className="tabs">
            {FILTERS.map((f) => (
              <button key={f.key} className={filter === f.key ? "on" : ""} onClick={() => setFilter(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {batches === null ? (
        <div className="skeleton" />
      ) : !batches.length ? (
        <div className="empty">
          <p className="display-sm">No briefings yet.</p>
          <p className="muted">Give Agent11 a command above. Answers land here as each call ends.</p>
        </div>
      ) : (
        batches.map((b) => (
          <div key={b.id} className="batch">
            <div className="batch-head">
              <span className="mono">{when(b.createdAt)}</span>
              <span className="mono muted">{b.inputType}</span>
              {b.rawCommandText && <p className="batch-cmd">“{b.rawCommandText}”</p>}
            </div>
            <div className="batch-cards">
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
