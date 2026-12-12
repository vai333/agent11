"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DATA_FIELDS, FIRST_MESSAGE, SYSTEM_PROMPT } from "@/lib/blueprint";
import { useProfile } from "./AppShell";

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  return (
    <button
      className="btn secondary sm"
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
    <div className={`toggle ${disabled ? "disabled" : ""}`} onClick={() => !disabled && onChange(!on)}>
      <button type="button" className={`switch ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={label} disabled={disabled}>
        <i />
      </button>
      <span>
        <strong>{label}</strong>
        <small>{help}</small>
      </span>
    </div>
  );
}

export default function Setup() {
  const { profile, integrations, webhookUrl, live, save } = useProfile();
  const [f, setF] = useState({ fullName: "", voiceId: "", agentId: "", phoneNumberId: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile) setF({ fullName: profile.fullName, voiceId: profile.voiceId ?? "", agentId: profile.agentId ?? "", phoneNumberId: profile.phoneNumberId ?? "" });
  }, [profile]);

  if (!profile || !integrations) return <div className="page"><div className="skeleton" /></div>;

  const pickProvider = async (v: "ELEVENLABS" | "BOLNA") => {
    try {
      await save({ voiceProvider: v });
      toast.success(v === "BOLNA" ? "Calls will use Bolna" : "Calls will use ElevenLabs");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const flip = async (k: "transparentDisclosure" | "requireConfirmDispatch" | "simulationMode", v: boolean) => {
    try {
      await save({ [k]: v });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const saveForm = async () => {
    setBusy(true);
    try {
      await save(f);
      toast.success("Saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const bolna = profile.voiceProvider === "BOLNA";
  const conns: [string, boolean, string][] = [
    ["Database", integrations.database, "DATABASE_URL"],
    ["AI planner (voice, PDFs, smart simulations)", integrations.gemini, "GEMINI_API_KEY or OPENROUTER_API_KEY"],
    ...(bolna
      ? ([
          ["Bolna account", integrations.bolnaKey, "BOLNA_API_KEY"],
          ["Bolna voice agent", integrations.bolnaAgent, "BOLNA_AGENT_ID"],
        ] as [string, boolean, string][])
      : ([
          ["ElevenLabs account", integrations.elevenlabs, "ELEVENLABS_API_KEY"],
          ["Voice agent", integrations.agent, "ELEVENLABS_AGENT_ID"],
          ["Phone number", integrations.phone, "ELEVENLABS_PHONE_NUMBER_ID"],
          ["Webhook secret", integrations.webhookSecret, "ELEVENLABS_WEBHOOK_SECRET"],
        ] as [string, boolean, string][])),
  ];
  const sim = profile.simulationMode || integrations.simulationForcedByEnv;

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="h1">Setup</h1>
        <p className="lead">{sim ? "You're in Simulation mode: calls are realistic but nobody is actually dialled." : "Live mode: Agent11 places real phone calls."}</p>
      </header>

      <section className="set-block">
        <h2 className="h3">You</h2>
        <label className="field">
          <span>Your name</span>
          <input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
          <em className="help">Used when the agent introduces itself on your behalf.</em>
        </label>
        <label className="field">
          <span>
            Your cloned voice ID <small>optional</small>
          </span>
          <input className="mono-in" value={f.voiceId} onChange={(e) => setF({ ...f, voiceId: e.target.value })} placeholder="Paste the voice_id from ElevenLabs" />
        </label>
        <div>
          <button className="btn primary" onClick={saveForm} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </section>

      <section className="set-block">
        <h2 className="h3">Calling service</h2>
        <div className="mode-pick">
          <button className="mode-card" style={bolna ? undefined : { borderColor: "var(--ink)" }} onClick={() => pickProvider("ELEVENLABS")} aria-pressed={!bolna}>
            <span className="badge">{bolna ? "" : "Selected"}</span>
            <strong className="h3">ElevenLabs + Twilio</strong>
            <p>Your cloned voice. Needs a Twilio number.</p>
          </button>
          <button className="mode-card" style={bolna ? { borderColor: "var(--ink)" } : undefined} onClick={() => pickProvider("BOLNA")} aria-pressed={bolna}>
            <span className="badge">{bolna ? "Selected" : "Built for India"}</span>
            <strong className="h3">Bolna</strong>
            <p>Indian numbers and Hindi / Hinglish. Free trial account.</p>
          </button>
        </div>
      </section>

      <section className="set-block">
        <h2 className="h3">How calls work</h2>
        <Toggle
          on={sim}
          disabled={integrations.simulationForcedByEnv}
          onChange={(v) => flip("simulationMode", v)}
          label="Simulation mode"
          help={integrations.simulationForcedByEnv ? "Locked on by AGENT11_SIMULATION_MODE in the environment." : "Try everything without real calls or cost. Turn off to dial real numbers."}
        />
        <Toggle on={profile.requireConfirmDispatch} onChange={(v) => flip("requireConfirmDispatch", v)} label="Check the plan before calling" help="Review and edit each call before it goes out." />
        <Toggle on={profile.transparentDisclosure} onChange={(v) => flip("transparentDisclosure", v)} label="Say it's an AI assistant" help="The agent tells people it is your AI assistant speaking in your voice. Recommended." />
      </section>

      <section className="set-block">
        <h2 className="h3">Connections</h2>
        <div>
          {conns.map(([name, ok, env]) => (
            <div key={name} className={`conn ${ok ? "ok" : ""}`}>
              <span className="tick">{ok ? "✓" : "–"}</span>
              {name}
              {!ok && <small>Add {env}</small>}
            </div>
          ))}
        </div>
        {live && (
          <p className="small">
            <strong>Call length:</strong> each call ends automatically after {live.budgetMin} minutes. {live.usedMin} minutes of live calls so far.
          </p>
        )}
        <p className="muted small">Keys live in the server environment and never reach the browser.</p>
      </section>

      {bolna && (
        <details className="set-block guide" open>
          <summary className="h3" style={{ cursor: "pointer" }}>
            Bolna: before your first real call
          </summary>
          <div className="stack" style={{ marginTop: 20 }}>
            <ol>
              <li>On a free Bolna account you can only call phones you have verified. In the Bolna dashboard, open your agent and use <strong>Get a call from agent</strong> to verify each phone once.</li>
              <li>Bolna calls from your account&apos;s default number unless you set <code>BOLNA_FROM_NUMBER</code> to a number you bought there.</li>
              <li>Results appear on their own while a call is active. To also receive them instantly after a deploy, add <code>{"{your-site}/api/webhooks/bolna?token=<BOLNA_WEBHOOK_TOKEN>"}</code> as the agent&apos;s webhook URL.</li>
              <li>Agents may only dial during calling hours set on the agent (commonly 9am to 9pm India time).</li>
            </ol>
          </div>
        </details>
      )}

      <details className="set-block guide">
        <summary className="h3" style={{ cursor: "pointer" }}>
          Connect ElevenLabs for real calls
        </summary>
        <div className="stack" style={{ marginTop: 20 }}>
          <ol>
            <li>In ElevenLabs, create one voice agent and connect a Twilio phone number.</li>
            <li>Paste the first message and system prompt below into the agent.</li>
            <li>Add the four data fields under Analysis → Data collection.</li>
            <li>Add the webhook URL under Post-call webhooks and keep its signing secret.</li>
            <li>Put the keys in your environment, then turn off Simulation mode.</li>
          </ol>
          <div className="code">
            <div className="code-head">First message <Copy text={FIRST_MESSAGE} /></div>
            <pre>{FIRST_MESSAGE}</pre>
          </div>
          <div className="code">
            <div className="code-head">System prompt <Copy text={SYSTEM_PROMPT} /></div>
            <pre className="tall">{SYSTEM_PROMPT}</pre>
          </div>
          <div className="code">
            <div className="code-head">Data collection fields</div>
            {DATA_FIELDS.map((d) => (
              <div key={d.id} className="field-row">
                <code>{d.id}</code>
                <span className="muted">{d.description}</span>
                <Copy text={d.description} />
              </div>
            ))}
          </div>
          <div className="code">
            <div className="code-head">Post-call webhook URL <Copy text={webhookUrl} /></div>
            <pre>{webhookUrl}</pre>
          </div>
          <p className="muted small">On localhost without a tunnel, use “Refresh” on a call in Briefings to pull the result straight from ElevenLabs.</p>
          <div className="grid2">
            <label className="field">
              <span>
                Agent ID <small>overrides the environment</small>
              </span>
              <input className="mono-in" value={f.agentId} onChange={(e) => setF({ ...f, agentId: e.target.value })} />
            </label>
            <label className="field">
              <span>
                Phone number ID <small>overrides the environment</small>
              </span>
              <input className="mono-in" value={f.phoneNumberId} onChange={(e) => setF({ ...f, phoneNumberId: e.target.value })} />
            </label>
          </div>
          <div>
            <button className="btn primary" onClick={saveForm} disabled={busy}>
              Save
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
