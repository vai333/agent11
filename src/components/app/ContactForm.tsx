"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, ROLE_ALIASES, type Contact } from "@/lib/client";

const ROLES = Object.keys(ROLE_ALIASES);
const LANGS = ["English", "Hinglish", "Hindi", "Regional"];

export function normalisePhone(raw: string) {
  const s = raw.replace(/[\s\-().]/g, "");
  if (/^[6-9]\d{9}$/.test(s)) return `+91${s}`;
  return s;
}

export type ContactDraft = {
  name: string;
  role: string;
  aliases: string[];
  phoneNumber: string;
  preferredLanguage: string;
  toneNotes: string;
  contextNotes: string;
};

export const emptyDraft = (name = ""): ContactDraft => ({
  name,
  role: "",
  aliases: [],
  phoneNumber: "",
  preferredLanguage: "English",
  toneNotes: "",
  contextNotes: "",
});

export const draftOf = (c: Contact): ContactDraft => ({
  name: c.name,
  role: c.role,
  aliases: c.aliases,
  phoneNumber: c.phoneNumber,
  preferredLanguage: c.preferredLanguage,
  toneNotes: c.toneNotes ?? "",
  contextNotes: c.contextNotes ?? "",
});

export default function ContactForm({
  initial,
  id,
  onSaved,
  onCancel,
  onDelete,
  compact = false,
}: {
  initial: ContactDraft;
  id?: string;
  onSaved: (c: Contact) => void;
  onCancel?: () => void;
  onDelete?: () => void;
  compact?: boolean;
}) {
  const [d, setD] = useState(initial);
  const [alias, setAlias] = useState("");
  const [err, setErr] = useState<{ field?: string; msg?: string }>({});
  const [busy, setBusy] = useState(false);

  const set = (p: Partial<ContactDraft>) => setD((x) => ({ ...x, ...p }));
  const pickRole = (role: string) => {
    const sugg = ROLE_ALIASES[role] ?? [];
    const family = /Mother|Father|Brother|Sister|Spouse/.test(role);
    set({
      role,
      aliases: [...new Set([...d.aliases, ...sugg])],
      preferredLanguage: d.preferredLanguage === "English" && family ? "Hinglish" : d.preferredLanguage,
      toneNotes: d.toneNotes || (family ? "Warm and respectful, always 'Aap'. Keep it under a minute." : "Crisp and specific. Ask for dates, numbers and next steps."),
    });
  };
  const addAlias = () => {
    const a = alias.trim();
    if (a && !d.aliases.includes(a)) set({ aliases: [...d.aliases, a] });
    setAlias("");
  };

  const save = async () => {
    setBusy(true);
    setErr({});
    try {
      const body = JSON.stringify({ ...d, phoneNumber: normalisePhone(d.phoneNumber) });
      const r = id
        ? await api<{ contact: Contact }>(`/api/contacts/${id}`, { method: "PATCH", body })
        : await api<{ contact: Contact }>("/api/contacts", { method: "POST", body });
      toast.success(`${r.contact.name} ${id ? "updated" : "added"}`);
      onSaved(r.contact);
    } catch (e) {
      const data = (e as { data?: { field?: string } }).data;
      setErr({ field: data?.field, msg: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <label className={`field ${err.field === "name" ? "bad" : ""}`}>
        <span>Name</span>
        <input value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Abhinav Rao" autoComplete="off" />
      </label>

      <div className="field">
        <span>Who are they to you?</span>
        <input list="roles" value={d.role} onChange={(e) => set({ role: e.target.value })} onBlur={(e) => ROLE_ALIASES[e.target.value] && pickRole(e.target.value)} placeholder="Legal Counsel, CFO, Mother…" aria-label="Role" />
        <datalist id="roles">
          {ROLES.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <div className="role-pick">
          {ROLES.slice(0, 8).map((r) => (
            <button key={r} className={d.role === r ? "on" : ""} onClick={() => pickRole(r)} type="button">
              {r}
            </button>
          ))}
        </div>
      </div>

      <label className={`field ${err.field === "phoneNumber" ? "bad" : ""}`}>
        <span>Phone number</span>
        <input
          className="mono-in"
          value={d.phoneNumber}
          onChange={(e) => set({ phoneNumber: e.target.value })}
          onBlur={(e) => set({ phoneNumber: normalisePhone(e.target.value) })}
          placeholder="98123 45678"
          inputMode="tel"
        />
        <em className="help">+91 is added automatically to 10-digit Indian numbers.</em>
      </label>

      {!compact && (
        <details className="more">
          <summary>More options</summary>
          <div className="stack">
            <label className="field">
              <span>Language they prefer</span>
              <select value={d.preferredLanguage} onChange={(e) => set({ preferredLanguage: e.target.value })}>
                {LANGS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <div className="field">
              <span>
                Nicknames <small>so “my lawyer” or “Mummy” finds them</small>
              </span>
              <div className="alias-box">
                {d.aliases.map((a) => (
                  <span key={a} className="chip">
                    {a}
                    <button type="button" onClick={() => set({ aliases: d.aliases.filter((x) => x !== a) })} aria-label={`Remove ${a}`}>
                      ✕
                    </button>
                  </span>
                ))}
                <input
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addAlias();
                    }
                  }}
                  onBlur={addAlias}
                  placeholder="Add a nickname and press Enter"
                  aria-label="Add nickname"
                />
              </div>
            </div>
            <label className="field">
              <span>How should Agent11 speak to them?</span>
              <input value={d.toneNotes} onChange={(e) => set({ toneNotes: e.target.value })} placeholder="Warm, always 'Aap', under a minute" />
            </label>
            <label className="field">
              <span>Anything it should know?</span>
              <textarea rows={2} value={d.contextNotes} onChange={(e) => set({ contextNotes: e.target.value })} placeholder="Handles the Mehra arbitration" />
            </label>
          </div>
        </details>
      )}

      {err.msg && <p className="form-err" role="alert">{err.msg}</p>}
      <div className="form-actions">
        {onDelete && (
          <button className="btn ghost danger" onClick={onDelete} type="button" style={{ marginRight: "auto" }}>
            Delete
          </button>
        )}
        {onCancel && (
          <button className="btn ghost" onClick={onCancel} type="button">
            Cancel
          </button>
        )}
        <button className="btn primary" onClick={save} disabled={busy} type="button">
          {busy ? "Saving…" : id ? "Save" : "Add person"}
        </button>
      </div>
    </div>
  );
}
