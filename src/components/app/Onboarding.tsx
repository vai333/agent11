"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, toneOf, type Contact } from "@/lib/client";
import ContactForm, { emptyDraft } from "./ContactForm";
import { useProfile } from "./AppShell";

export default function Onboarding() {
  const { profile, integrations, save } = useProfile();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile?.fullName === "Executive User" ? "" : profile?.fullName ?? "");
  const [voiceId, setVoiceId] = useState(profile?.voiceId ?? "");
  const [disclosure, setDisclosure] = useState(profile?.transparentDisclosure ?? true);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    api<{ contacts: Contact[] }>("/api/contacts").then((d) => setContacts(d.contacts)).catch(() => null);
  }, []);

  const next1 = async () => {
    if (!name.trim()) return toast.error("Tell Agent11 your name.");
    await save({ fullName: name.trim(), voiceId: voiceId.trim() || null, transparentDisclosure: disclosure });
    setStep(1);
  };
  const finish = async (simulation: boolean) => {
    await save({ simulationMode: simulation, onboardingCompleted: true });
    toast.success(simulation ? "You're set. Try your first command." : "Live mode on. Finish the ElevenLabs setup next.");
    if (!simulation) window.location.href = "/setup";
  };

  return (
    <div className="modal onboard">
      <div className="modal-card wide">
        <div className="steps-bar">
          {["Identity", "Inner Circle", "Mode"].map((s, i) => (
            <span key={s} className={i <= step ? "on" : ""}>
              {String(i + 1).padStart(2, "0")} · {s}
            </span>
          ))}
        </div>

        {step === 0 && (
          <div className="ob">
            <h2 className="display h-lg">Welcome to Agent11.</h2>
            <p className="muted lede-sm">One voice, every room. First, who are we calling on behalf of?</p>
            <label className="field">
              <span>Your name</span>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Vaibhav" onKeyDown={(e) => e.key === "Enter" && void next1()} />
            </label>
            <label className="field">
              <span>ElevenLabs cloned voice_id (optional, add later)</span>
              <input className="mono-in" value={voiceId} onChange={(e) => setVoiceId(e.target.value)} placeholder="paste voice_id" />
            </label>
            <label className="toggle">
              <button type="button" className={`switch ${disclosure ? "on" : ""}`} onClick={() => setDisclosure(!disclosure)} aria-pressed={disclosure}>
                <i />
              </button>
              <span>
                <strong>Transparent disclosure (recommended)</strong>
                <em>The agent introduces itself as “{name || "your"}’s AI proxy, calling on their behalf”.</em>
              </span>
            </label>
            <div className="form-actions">
              <button className="pill solid" onClick={next1}>
                <span className="pill-in" data-t="Continue">Continue</span>
              </button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="ob">
            <h2 className="display h-lg">Who matters most?</h2>
            <p className="muted lede-sm">Add 1–3 people now: your lawyer, CFO, a team lead, or family. Pick a role and nicknames fill in automatically.</p>
            {contacts.length > 0 && (
              <div className="alias-row static">
                {contacts.map((c) => (
                  <span key={c.id} className={`chip tone-${toneOf(c.role)}`}>
                    {c.name} · {c.role}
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
              <button className="link-btn" onClick={() => setStep(0)}>← Back</button>
              <button className="pill solid" onClick={() => (contacts.length ? setStep(2) : toast.error("Add at least one person."))}>
                <span className="pill-in" data-t={`Continue with ${contacts.length}`}>Continue with {contacts.length}</span>
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="ob">
            <h2 className="display h-lg">How should we start?</h2>
            <div className="mode-pick">
              <button className="mode-card" onClick={() => finish(true)}>
                <span className="eyebrow">Recommended</span>
                <strong className="display-sm">Simulation mode</strong>
                <p>Full experience with realistic simulated calls. No telephony spend, nothing to configure{integrations?.gemini ? "" : " (add a Gemini key for richer results)"}.</p>
              </button>
              <button className="mode-card" onClick={() => finish(false)}>
                <span className="eyebrow">15 minutes</span>
                <strong className="display-sm">Live calls</strong>
                <p>Connect ElevenLabs Agents + Twilio and dial real numbers in your cloned voice.</p>
              </button>
            </div>
            <button className="link-btn" onClick={() => setStep(1)}>← Back</button>
          </div>
        )}
      </div>
    </div>
  );
}
