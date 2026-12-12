"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api, maskPhone, toneOf, type Contact } from "@/lib/client";
import ContactForm, { draftOf, emptyDraft } from "./ContactForm";

export default function Contacts() {
  const params = useSearchParams();
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [editing, setEditing] = useState<Contact | "new" | null>(params.get("new") ? "new" : null);

  const load = useCallback(async () => {
    const d = await api<{ contacts: Contact[] }>("/api/contacts");
    setContacts(d.contacts);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (c: Contact) => {
    if (!confirm(`Remove ${c.name} from your Inner Circle? Their past briefings will be deleted too.`)) return;
    await api(`/api/contacts/${c.id}`, { method: "DELETE" });
    toast.success(`${c.name} removed`);
    void load();
  };

  return (
    <div className="page">
      <div className="feed-head">
        <div>
          <p className="eyebrow">{contacts ? `${contacts.length} people` : "Loading"}</p>
          <h1 className="display h-lg">Inner Circle</h1>
          <p className="muted lede-sm">Your counsel, your leadership team, your family. Everyone Agent11 can call on your behalf.</p>
        </div>
        <button className="pill solid" onClick={() => setEditing("new")}>
          <span className="pill-in" data-t="Add person">Add person</span>
        </button>
      </div>

      <div className="contact-grid">
        {contacts?.map((c) => (
          <article key={c.id} className={`contact-card tone-${toneOf(c.role)}`}>
            <div className="row-between">
              <div className="avatar-init display">{c.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}</div>
              <span className="role-badge">{c.role}</span>
            </div>
            <h3 className="display-sm">{c.name}</h3>
            <p className="mono muted">
              {maskPhone(c.phoneNumber)} · {c.preferredLanguage}
            </p>
            {c.aliases.length > 0 && (
              <div className="alias-row static">
                {c.aliases.map((a) => (
                  <span key={a} className="chip">
                    {a}
                  </span>
                ))}
              </div>
            )}
            {c.toneNotes && <p className="small muted tone-note">“{c.toneNotes}”</p>}
            <div className="card-foot">
              <span className="mono muted">{c._count?.callTasks ?? 0} calls</span>
              <span className="grow" />
              <button className="link-btn" onClick={() => setEditing(c)}>
                Edit
              </button>
              <button className="link-btn danger" onClick={() => remove(c)}>
                Delete
              </button>
              <Link className="pill tiny solid" href={`/command?to=${c.id}`}>
                <span className="pill-in" data-t="Call">Call</span>
              </Link>
            </div>
          </article>
        ))}
        {contacts && !contacts.length && (
          <div className="empty">
            <p className="display-sm">Nobody here yet.</p>
            <p className="muted">Add your lawyer, CFO, team leads or family to start dispatching calls.</p>
          </div>
        )}
      </div>

      {editing && (
        <div className="modal" onClick={(e) => e.target === e.currentTarget && setEditing(null)}>
          <div className="modal-card">
            <div className="row-between">
              <h2 className="display h-md">{editing === "new" ? "Add to Inner Circle" : `Edit ${editing.name}`}</h2>
              <button className="link-btn" onClick={() => setEditing(null)}>
                Close ✕
              </button>
            </div>
            <ContactForm
              key={editing === "new" ? "new" : editing.id}
              id={editing === "new" ? undefined : editing.id}
              initial={editing === "new" ? emptyDraft(params.get("new") ?? "") : draftOf(editing)}
              onCancel={() => setEditing(null)}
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
