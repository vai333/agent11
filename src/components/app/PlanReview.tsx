"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, maskPhone, toneOf, type Batch, type Contact, type Task } from "@/lib/client";

type Draft = Pick<Task, "id" | "contactId" | "questionOrTopic" | "objective" | "firstMessage" | "knowledgeBrief" | "mode"> & { removed?: boolean };

export default function PlanReview({
  batch,
  unmatched,
  contacts,
  planner,
  onDispatched,
  onCancel,
  onReplan,
}: {
  batch: Batch;
  unmatched: string[];
  contacts: Contact[];
  planner: string;
  onDispatched: () => void;
  onCancel: () => void;
  onReplan: (text: string, contactIds: string[]) => void;
}) {
  const [drafts, setDrafts] = useState<Draft[]>(
    batch.tasks.map((t) => ({ id: t.id, contactId: t.contactId, questionOrTopic: t.questionOrTopic, objective: t.objective, firstMessage: t.firstMessage, knowledgeBrief: t.knowledgeBrief, mode: t.mode })),
  );
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const live = drafts.filter((d) => !d.removed);
  const set = (id: string, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const byId = (id: string) => contacts.find((c) => c.id === id);

  const dispatch = async () => {
    if (!live.length) return toast.error("Nothing left to dispatch.");
    setBusy(true);
    try {
      await api("/api/dispatch", {
        method: "POST",
        body: JSON.stringify({
          batchId: batch.id,
          tasks: live.map(({ id, contactId, questionOrTopic, objective, firstMessage, knowledgeBrief }) => ({ id, contactId, questionOrTopic, objective, firstMessage, knowledgeBrief })),
          removeTaskIds: drafts.filter((d) => d.removed).map((d) => d.id),
        }),
      });
      toast.success(`Dialing ${live.length} ${live.length === 1 ? "person" : "people"} in parallel`);
      onDispatched();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="review">
      <div className="review-head">
        <div>
          <p className="eyebrow">Call plan · review before dialing</p>
          <h2 className="display h-md">
            {live.length} {live.length === 1 ? "call" : "calls"}, in parallel
          </h2>
          {batch.rawCommandText && <p className="muted quote">“{batch.rawCommandText}”</p>}
        </div>
        <span className="mono muted">{planner === "gemini" ? "Planned by Gemini 2.5 Flash" : "Planned by rules (no Gemini key)"}</span>
      </div>

      {unmatched.length > 0 && (
        <div className="warn">
          <strong>Not in your Inner Circle:</strong>
          {unmatched.map((name) => (
            <span key={name} className="warn-item">
              {name}
              <select
                defaultValue=""
                onChange={(e) => {
                  const c = byId(e.target.value);
                  if (c) onReplan(`${batch.rawCommandText ?? ""} (${name} means ${c.name})`, [c.id]);
                }}
              >
                <option value="" disabled>
                  Assign to…
                </option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.role}
                  </option>
                ))}
              </select>
              <a href={`/contacts?new=${encodeURIComponent(name)}`}>or add them</a>
            </span>
          ))}
        </div>
      )}

      <div className="plan-grid">
        {drafts.map((d) => {
          const c = byId(d.contactId);
          if (!c) return null;
          return (
            <article key={d.id} className={`plan-card tone-${toneOf(c.role)} ${d.removed ? "removed" : ""}`}>
              <div className="row-between">
                <div>
                  <h3 className="display-sm">{c.name}</h3>
                  <span className="mono muted">
                    {c.role} · {c.preferredLanguage} · {maskPhone(c.phoneNumber)}
                  </span>
                </div>
                <div className="row-gap">
                  <span className={`mode mode-${d.mode.toLowerCase()}`}>{d.mode}</span>
                  <button className="link-btn" onClick={() => set(d.id, { removed: !d.removed })}>
                    {d.removed ? "Restore" : "Remove"}
                  </button>
                </div>
              </div>
              {!d.removed && (
                <>
                  <label className="field">
                    <span>{d.mode === "EXPLAIN" ? "Topic" : "Question"}</span>
                    <input value={d.questionOrTopic} onChange={(e) => set(d.id, { questionOrTopic: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>Opening line</span>
                    <textarea rows={2} value={d.firstMessage} onChange={(e) => set(d.id, { firstMessage: e.target.value })} />
                  </label>
                  <button className="link-btn" onClick={() => setOpen((o) => ({ ...o, [d.id]: !o[d.id] }))}>
                    {open[d.id] ? "Hide agent instructions" : d.mode === "EXPLAIN" ? "Instructions & teaching brief" : "Agent instructions"}
                  </button>
                  {open[d.id] && (
                    <>
                      <label className="field">
                        <span>Objective for the voice agent</span>
                        <textarea rows={4} value={d.objective} onChange={(e) => set(d.id, { objective: e.target.value })} />
                      </label>
                      {d.mode === "EXPLAIN" && (
                        <label className="field">
                          <span>Spoken teaching brief</span>
                          <textarea rows={9} value={d.knowledgeBrief ?? ""} onChange={(e) => set(d.id, { knowledgeBrief: e.target.value })} />
                        </label>
                      )}
                    </>
                  )}
                </>
              )}
            </article>
          );
        })}
      </div>

      <div className="review-actions">
        <button className="link-btn" onClick={onCancel} disabled={busy}>
          Discard plan
        </button>
        <button className="pill solid big gold" onClick={dispatch} disabled={busy || !live.length}>
          <span className="pill-in" data-t={busy ? "Dialing…" : `Dispatch ${live.length} ${live.length === 1 ? "call" : "calls"} now`}>
            {busy ? "Dialing…" : `Dispatch ${live.length} ${live.length === 1 ? "call" : "calls"} now`}
          </span>
        </button>
      </div>
    </section>
  );
}
