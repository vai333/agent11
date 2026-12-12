"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, type Contact } from "@/lib/client";
import ContactForm, { emptyDraft } from "./ContactForm";
import { useProfile } from "./AppShell";

export default function Onboarding() {
  const { profile, save } = useProfile();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile?.fullName === "Executive User" ? "" : profile?.fullName ?? "");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    api<{ contacts: Contact[] }>("/api/contacts").then((d) => setContacts(d.contacts)).catch(() => null);
  }, []);

  const next1 = async () => {
    if (!name.trim()) return toast.error("Tell Agent11 your name first.");
    await save({ fullName: name.trim() });
    setStep(1);
  };
  const finish = async (simulation: boolean) => {
    await save({ simulationMode: simulation, onboardingCompleted: true });
    if (!simulation) window.location.href = "/setup";
  };

  return (
    <div className="modal">
      <div className="modal-card wide" role="dialog" aria-modal="true" aria-label="Welcome to Agent11">
        <div className="steps-bar">
          {["You", "Your people", "Mode"].map((s, i) => (
            <span key={s} className={i <= step ? "on" : ""}>
              {i + 1}. {s}
            </span>
          ))}
        </div>

        {step === 0 && (
          <div className="ob">
            <h2 className="h1">Welcome to Agent11</h2>
            <p className="lead">One voice, every room. First, what should we call you?</p>
            <label className="field">
              <span>Your name</span>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Vaibhav" onKeyDown={(e) => e.key === "Enter" && void next1()} />
            </label>
            <div className="form-actions">
              <button className="btn primary lg" onClick={next1}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="ob">
            <h2 className="h1">Who do you talk to most?</h2>
            <p className="lead">Add one to three people: your lawyer, CFO, a team lead or family.</p>
            {contacts.length > 0 && (
              <div className="chips">
                {contacts.map((c) => (
                  <span key={c.id} className="chip">
                    ✓ {c.name} · {c.role}
                  </span>
                ))}
              </div>
            )}
            <ContactForm
              key={formKey}
              compact
              initial={emptyDraft()}
              onSaved={(c) => {
                setContacts((x) => [...x, c]);
                setFormKey((k) => k + 1);
              }}
            />
            <div className="form-actions">
              <button className="btn ghost" onClick={() => setStep(0)}>
                Back
              </button>
              <button className="btn primary lg" onClick={() => (contacts.length ? setStep(2) : toast.error("Add at least one person."))}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="ob">
            <h2 className="h1">How do you want to start?</h2>
            <div className="mode-pick">
              <button className="mode-card" onClick={() => finish(true)}>
                <span className="badge">Recommended</span>
                <strong className="h3">Try it first</strong>
                <p>Realistic simulated calls. Nothing to set up and no cost.</p>
              </button>
              <button className="mode-card" onClick={() => finish(false)}>
                <span className="badge">About 15 minutes</span>
                <strong className="h3">Make real calls</strong>
                <p>Connect ElevenLabs and a phone number to dial real people in your voice.</p>
              </button>
            </div>
            <div>
              <button className="btn ghost" onClick={() => setStep(1)}>
                Back
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
