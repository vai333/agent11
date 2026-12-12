"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DATA_FIELDS, DYNAMIC_VARS, FIRST_MESSAGE, SYSTEM_PROMPT } from "@/lib/blueprint";
import { useProfile } from "./AppShell";

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  return (
    <button
      className="copy-btn"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        toast.success("Copied");
      }}
    >
      {label}
    </button>
  );
}

function Toggle({ on, onChange, label, help, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; help: string; disabled?: boolean }) {
  return (
    <label className={`toggle ${disabled ? "disabled" : ""}`}>
      <button type="button" className={`switch ${on ? "on" : ""}`} onClick={() => !disabled && onChange(!on)} aria-pressed={on} disabled={disabled}>
        <i />
      </button>
      <span>
        <strong>{label}</strong>
        <em>{help}</em>
      </span>
    </label>
  );
}

export default function Setup() {
  const { profile, integrations, webhookUrl, save } = useProfile();
  const [f, setF] = useState({ fullName: "", voiceId: "", agentId: "", phoneNumberId: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile) setF({ fullName: profile.fullName, voiceId: profile.voiceId ?? "", agentId: profile.agentId ?? "", phoneNumberId: profile.phoneNumberId ?? "" });
  }, [profile]);

  if (!profile || !integrations) return <div className="page"><div className="skeleton" /></div>;

  const flip = async (k: "transparentDisclosure" | "requireConfirmDispatch" | "simulationMode", v: boolean) => {
    try {
      await save({ [k]: v });
      toast.success("Saved");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const saveForm = async () => {
    setBusy(true);
    try {
      await save(f);
      toast.success("Profile saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const chips: [string, boolean, string][] = [
    ["Database", integrations.database, "DATABASE_URL"],
    ["Gemini planner", integrations.gemini, "GEMINI_API_KEY"],
    ["ElevenLabs API", integrations.elevenlabs, "ELEVENLABS_API_KEY"],
    ["Agent", integrations.agent, "ELEVENLABS_AGENT_ID or field below"],
    ["Phone number", integrations.phone, "ELEVENLABS_PHONE_NUMBER_ID or field below"],
    ["Webhook secret", integrations.webhookSecret, "ELEVENLABS_WEBHOOK_SECRET"],
  ];
  const fields = JSON.stringify(DATA_FIELDS, null, 2);

  return (
    <div className="page">
      <div className="feed-head">
        <div>
          <p className="eyebrow">Setup</p>
          <h1 className="display h-lg">Your proxy, configured</h1>
        </div>
      </div>

      <div className="setup-grid">
        <section className="panel">
          <h2 className="display-sm">Identity & voice</h2>
          <label className="field">
            <span>Your name (used in every call)</span>
            <input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
          </label>
          <label className="field">
            <span>ElevenLabs cloned voice_id (optional)</span>
            <input className="mono-in" value={f.voiceId} onChange={(e) => setF({ ...f, voiceId: e.target.value })} placeholder="e.g. 21m00Tcm4TlvDq8ikWAM" />
            <em className="help">Overrides the agent&apos;s voice per call. Enable &ldquo;voice override&rdquo; in the agent&apos;s Security settings first.</em>
          </label>
          <div className="grid2">
            <label className="field">
              <span>Agent id override</span>
              <input className="mono-in" value={f.agentId} onChange={(e) => setF({ ...f, agentId: e.target.value })} placeholder="uses ELEVENLABS_AGENT_ID" />
            </label>
            <label className="field">
              <span>Phone number id override</span>
              <input className="mono-in" value={f.phoneNumberId} onChange={(e) => setF({ ...f, phoneNumberId: e.target.value })} placeholder="uses ELEVENLABS_PHONE_NUMBER_ID" />
            </label>
          </div>
          <button className="pill solid" onClick={saveForm} disabled={busy}>
            <span className="pill-in" data-t={busy ? "Saving…" : "Save profile"}>{busy ? "Saving…" : "Save profile"}</span>
          </button>
        </section>

        <section className="panel">
          <h2 className="display-sm">Behaviour</h2>
          <Toggle
            on={profile.simulationMode || integrations.simulationForcedByEnv}
            disabled={integrations.simulationForcedByEnv}
            onChange={(v) => flip("simulationMode", v)}
            label="Simulation mode"
            help={integrations.simulationForcedByEnv ? "Forced on by AGENT11_SIMULATION_MODE=true in the environment." : "Realistic simulated calls, no telephony spend. Turn off to place real calls."}
          />
          <Toggle on={profile.requireConfirmDispatch} onChange={(v) => flip("requireConfirmDispatch", v)} label="Review before dialing" help="Preview and edit every planned call before it goes out." />
          <Toggle on={profile.transparentDisclosure} onChange={(v) => flip("transparentDisclosure", v)} label="Transparent disclosure" help="The agent says it is your AI assistant speaking in your voice. Recommended, and legally safer." />

          <h3 className="mono muted sub-h">Integrations</h3>
          <div className="int-chips">
            {chips.map(([name, ok, hint]) => (
              <span key={name} className={`int ${ok ? "ok" : ""}`} title={ok ? "Configured" : `Set ${hint}`}>
                <i />
                {name}
              </span>
            ))}
          </div>
          <p className="help">Keys are read from server environment variables only and never sent to the browser.</p>
        </section>
      </div>

      <section className="panel blueprint">
        <div className="row-between wrap">
          <div>
            <p className="eyebrow">ElevenLabs agent blueprint</p>
            <h2 className="display h-md">Configure your agent in 3 minutes</h2>
          </div>
          <a className="link-btn" href="https://elevenlabs.io/app/conversational-ai" target="_blank" rel="noreferrer">
            Open ElevenLabs Agents ↗
          </a>
        </div>
        <ol className="steps">
          <li>Create one agent. Connect a Twilio number under Phone Numbers and copy its <code>phone_number_id</code>.</li>
          <li>Paste the first message and system prompt below. The {DYNAMIC_VARS.length} dynamic variables are filled per call.</li>
          <li>Under Analysis → Data collection, add the four fields below.</li>
          <li>Under Post-call webhooks, add the URL below and copy the signing secret into <code>ELEVENLABS_WEBHOOK_SECRET</code>.</li>
          <li>Set <code>ELEVENLABS_API_KEY</code>, <code>ELEVENLABS_AGENT_ID</code>, <code>ELEVENLABS_PHONE_NUMBER_ID</code>, then turn Simulation mode off.</li>
        </ol>
        <div className="bp">
          <div className="bp-head"><span className="mono">1 · First message</span><Copy text={FIRST_MESSAGE} /></div>
          <pre>{FIRST_MESSAGE}</pre>
        </div>
        <div className="bp">
          <div className="bp-head"><span className="mono">2 · System prompt</span><Copy text={SYSTEM_PROMPT} /></div>
          <pre className="tall">{SYSTEM_PROMPT}</pre>
        </div>
        <div className="bp">
          <div className="bp-head"><span className="mono">3 · Data collection fields</span><Copy text={fields} /></div>
          <div className="dc">
            {DATA_FIELDS.map((d) => (
              <div key={d.id} className="dc-row">
                <code>{d.id}</code>
                <em className="mono">{d.type}</em>
                <p>{d.description}</p>
                <Copy text={d.description} label="Copy description" />
              </div>
            ))}
          </div>
        </div>
        <div className="bp">
          <div className="bp-head"><span className="mono">4 · Post-call webhook URL</span><Copy text={webhookUrl} /></div>
          <pre>{webhookUrl}</pre>
          <p className="help">Testing on localhost without a tunnel? Use &ldquo;Sync status&rdquo; on a briefing card; it fetches the result straight from ElevenLabs.</p>
        </div>
      </section>
    </div>
  );
}
