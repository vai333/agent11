"use client";

import { useCallback, useState } from "react";
import { toneOf } from "@/lib/tone";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api, maskPhone, type Contact } from "@/lib/client";
import { drop, useCached } from "@/lib/cache";
import ContactForm, { draftOf, emptyDraft } from "./ContactForm";

const initials = (n: string) => n.split(" ").map((p) => p[0]).slice(0, 2).join("");

export default function Contacts() {
  const params = useSearchParams();
  const [editing, setEditing] = useState<Contact | "new" | null>(params.get("new") ? "new" : null);

  const { data, reload } = useCached("contacts", () => api<{ contacts: (Contact & { _count?: { callTasks: number } })[] }>("/api/contacts"), 60_000);
  const contacts = data?.contacts ?? null;
  const load = useCallback(async () => {
    drop("contacts");
    await reload();
  }, [reload]);

  const remove = async (c: Contact) => {
    if (!confirm(`Remove ${c.name}? Their past answers will be deleted too.`)) return;
    await api(`/api/contacts/${c.id}`, { method: "DELETE" });
    toast.success(`${c.name} removed`);
    setEditing(null);
    void load();
  };

  return (
    <div className="page">
      <header className="page-head row between wrap">
        <div>
          <h1 className="h1">Inner Circle</h1>
          <p className="lead">The people Agent11 can call for you.</p>
        </div>
        <button className="btn primary" onClick={() => setEditing("new")}>
          + Add person
        </button>
      </header>

      {contacts === null ? (
        <div className="skeleton" />
      ) : !contacts.length ? (
        <div className="empty">
          <p className="h3">Nobody here yet</p>
          <p className="muted">Add your lawyer, CFO, team leads or family to get started.</p>
          <button className="btn primary" onClick={() => setEditing("new")}>
            + Add your first person
          </button>
        </div>
      ) : (
        <div className="people-grid">
          {contacts.map((c) => (
            <article key={c.id} className="person-card">
              <div className="row">
                <span className={`avatar t${toneOf(c.name)}`}>{initials(c.name)}</span>
                <div className="grow">
                  <strong className="h3">{c.name}</strong>
                  <p className="meta">{c.role}</p>
                </div>
              </div>
              <p className="meta">
                {maskPhone(c.phoneNumber)} · {c.preferredLanguage}
              </p>
              {c.aliases.length > 0 && (
                <div className="chips">
                  {c.aliases.slice(0, 4).map((a) => (
                    <span key={a} className="chip">
                      {a}
                    </span>
                  ))}
                </div>
              )}
              <div className="row">
                <Link className="btn primary sm" href={`/command?to=${c.id}`}>
                  Call
                </Link>
                <button className="btn secondary sm" onClick={() => setEditing(c)}>
                  Edit
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <div className="modal" onClick={(e) => e.target === e.currentTarget && setEditing(null)}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-label={editing === "new" ? "Add person" : `Edit ${editing.name}`}>
            <div className="row between">
              <h2 className="h2">{editing === "new" ? "Add a person" : editing.name}</h2>
              <button className="btn ghost sm" onClick={() => setEditing(null)} aria-label="Close">
                ✕
              </button>
            </div>
            <ContactForm
              key={editing === "new" ? "new" : editing.id}
              id={editing === "new" ? undefined : editing.id}
              initial={editing === "new" ? emptyDraft(params.get("new") ?? "") : draftOf(editing)}
              onCancel={() => setEditing(null)}
              onDelete={editing === "new" ? undefined : () => remove(editing)}
              onSaved={() => {
                setEditing(null);
                void load();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
