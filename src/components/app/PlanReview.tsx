"use client";

import { useState } from "react";
import { toneOf } from "@/lib/tone";
import { toast } from "sonner";
import { api, type Batch, type Contact, type Task } from "@/lib/client";

type Draft = Pick<Task, "id" | "contactId" | "questionOrTopic" | "objective" | "firstMessage" | "knowledgeBrief" | "mode"> & { removed?: boolean };

const initials = (n: string) => n.split(" ").map((p) => p[0]).slice(0, 2).join("");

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
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const live = drafts.filter((d) => !d.removed);
  const set = (id: string, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const byId = (id: string) => contacts.find((c) => c.id === id);

  const dispatch = async () => {
    if (!live.length) return toast.error("Nothing left to call.");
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
      toast.success(`Calling ${live.length} ${live.length === 1 ? "person" : "people"} now`);
      onDispatched();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="review" aria-label="Review the plan">
      <div className="review-top">
        <h2 className="h2">Check the plan</h2>
        <p className="muted">
          {live.length} {live.length === 1 ? "call" : "calls"} will go out at the same time. Edit anything, then press Call.
        </p>
        {batch.rawCommandText && (
          <p className="small" style={{ marginTop: 10 }}>
            <span className="muted">I heard: </span>“{batch.rawCommandText}”
          </p>
        )}
      </div>

      {unmatched.length > 0 && (
        <div className="notice-inline">
          <strong>Not in your Inner Circle: {unmatched.join(", ")}</strong>
          {unmatched.map((name) => (
            <span key={name}>
              <select
                defaultValue=""
                aria-label={`Who is ${name}?`}
                onChange={(e) => {
                  const c = byId(e.target.value);
                  if (c) onReplan(`${batch.rawCommandText ?? ""} (${name} means ${c.name})`, [c.id]);
                }}
              >
                <option value="" disabled>
                  Who is {name}?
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

      <div className="plan-list">
        {drafts.map((d) => {
          const c = byId(d.contactId);
          if (!c) return null;
          return (
            <article key={d.id} className={`plan-item ${d.removed ? "removed" : ""}`}>
              <div className="plan-head">
                <span className={`avatar t${toneOf(c.name)}`}>{initials(c.name)}</span>
                <div className="who">
                  <strong>{c.name}</strong>
                  <span className="muted small">{c.role}</span>
                </div>
                <span className={`tag ${d.mode === "EXPLAIN" ? "explain" : ""}`}>{d.mode === "EXPLAIN" ? "Explain a document" : "Question"}</span>
                <button className="btn ghost sm" onClick={() => set(d.id, { removed: !d.removed })}>
                  {d.removed ? "Add back" : "Remove"}
                </button>
              </div>
              {!d.removed && (
                <>
                  <label className="field">
                    <span>{d.mode === "EXPLAIN" ? "What to explain" : "What to ask"}</span>
                    <input value={d.questionOrTopic} onChange={(e) => set(d.id, { questionOrTopic: e.target.value })} />
                  </label>
                  {editing[d.id] ? (
                    <>
                      <label className="field">
                        <span>Opening line</span>
                        <textarea rows={2} value={d.firstMessage} onChange={(e) => set(d.id, { firstMessage: e.target.value })} />
                      </label>
                      <label className="field">
                        <span>Instructions for the agent</span>
                        <textarea rows={4} value={d.objective} onChange={(e) => set(d.id, { objective: e.target.value })} />
                      </label>
                      {d.mode === "EXPLAIN" && (
                        <label className="field">
                          <span>Spoken brief</span>
                          <textarea rows={9} value={d.knowledgeBrief ?? ""} onChange={(e) => set(d.id, { knowledgeBrief: e.target.value })} />
                        </label>
                      )}
                    </>
                  ) : (
                    <div className="row between">
                      <p className="say">
                        <b>Agent11 will start with</b>“{d.firstMessage}”
                      </p>
                    </div>
                  )}
                  <div>
                    <button className="btn ghost sm" onClick={() => setEditing((e) => ({ ...e, [d.id]: !e[d.id] }))}>
                      {editing[d.id] ? "Hide details" : "Edit what the agent says"}
                    </button>
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>

      <div className="review-actions">
        <span className="muted small grow">{planner === "gemini" ? "Planned with AI" : "Planned with built-in rules"}</span>
        <button className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn primary lg" onClick={dispatch} disabled={busy || !live.length}>
          {busy ? "Calling…" : `Call ${live.length} ${live.length === 1 ? "person" : "people"} now`}
        </button>
      </div>
    </section>
  );
}
