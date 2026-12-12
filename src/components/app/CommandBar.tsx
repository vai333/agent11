"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, type Batch, type Contact } from "@/lib/client";

const EXAMPLES = [
  "Call Abhinav for the case update, ask the CFO about last week's outage, and have marketing explain the sales dip.",
  "Mummy ko pucho khane mein kya bana hai aur papa ka evening plan jaan lo.",
  "Explain the attached term sheet to Papa in simple Hindi.",
  "Ask Meera what the outage cost us and when the fix ships.",
];
const MAX = 10 * 1024 * 1024;

export type PlanResult = { batch: Batch; unmatchedPeople: string[]; planner: string; requireConfirm: boolean };

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) if (MediaRecorder.isTypeSupported(m)) return m;
  return "";
}

export default function CommandBar({
  contacts,
  preselect,
  onPlanned,
}: {
  contacts: Contact[];
  preselect?: string | null;
  onPlanned: (r: PlanResult) => void;
}) {
  const [text, setText] = useState("");
  const [ex, setEx] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<string[]>(preselect ? [preselect] : []);
  const [showPeople, setShowPeople] = useState(Boolean(preselect));
  const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState(false);
  const [secs, setSecs] = useState(0);
  const [drag, setDrag] = useState(false);
  const mediaRef = useRef<{ mr: MediaRecorder; stream: MediaStream; ctx: AudioContext; raf: number; t: number } | null>(null);
  const chunks = useRef<Blob[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setInterval(() => setEx((e) => (e + 1) % EXAMPLES.length), 4200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (preselect) {
      setSelected([preselect]);
      setShowPeople(true);
    }
  }, [preselect]);

  const submit = async (audio?: Blob) => {
    if (!text.trim() && !audio && !file) {
      toast.error("Say or type a command first.");
      return;
    }
    const fd = new FormData();
    if (text.trim()) fd.append("textCommand", text.trim());
    if (audio) fd.append("audio", new File([audio], `command.${audio.type.includes("mp4") ? "m4a" : "webm"}`, { type: audio.type }));
    if (file) fd.append("document", file);
    fd.append("selectedContactIds", JSON.stringify(selected));
    setBusy(true);
    try {
      const r = await api<PlanResult>("/api/plan", { method: "POST", body: fd });
      onPlanned(r);
      setText("");
      setFile(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const startRec = async () => {
    const mime = pickMime();
    if (mime === null || !navigator.mediaDevices?.getUserMedia) {
      toast.error("This browser can't record audio. Type the command instead.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      toast.error("Microphone access was blocked. Allow it in the browser's site settings, or type instead.");
      return;
    }
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    chunks.current = [];
    mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    mr.onstop = () => {
      const blob = new Blob(chunks.current, { type: mr.mimeType || "audio/webm" });
      if (blob.size < 1200) {
        toast.error("That recording was empty. Hold the mic and speak for a second or two.");
        return;
      }
      void submit(blob);
    };
    mr.start(250);
    // waveform
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const t0 = performance.now();
    const draw = () => {
      const c = canvas.current;
      if (c) {
        const g = c.getContext("2d")!;
        const w = (c.width = c.clientWidth * 2);
        const h = (c.height = c.clientHeight * 2);
        an.getByteTimeDomainData(buf);
        g.clearRect(0, 0, w, h);
        const bars = 64;
        const step = Math.floor(buf.length / bars);
        for (let i = 0; i < bars; i++) {
          let peak = 0;
          for (let j = 0; j < step; j++) peak = Math.max(peak, Math.abs(buf[i * step + j] - 128) / 128);
          const bh = Math.max(4, peak * h * 1.8);
          g.fillStyle = "#C9A96E";
          g.fillRect((i * w) / bars + 2, (h - bh) / 2, w / bars - 5, bh);
        }
      }
      setSecs((performance.now() - t0) / 1000);
      if (mediaRef.current) mediaRef.current.raf = requestAnimationFrame(draw);
    };
    mediaRef.current = { mr, stream, ctx, raf: 0, t: t0 };
    setRec(true);
    draw();
  };

  const stopRec = () => {
    const m = mediaRef.current;
    if (!m) return;
    cancelAnimationFrame(m.raf);
    mediaRef.current = null;
    m.mr.stop();
    m.stream.getTracks().forEach((t) => t.stop());
    void m.ctx.close();
    setRec(false);
    setSecs(0);
  };

  const takeFile = (f?: File | null) => {
    if (!f) return;
    if (!/\.(pdf|txt|md)$/i.test(f.name)) return toast.error("Attach a PDF, TXT or MD file.");
    if (f.size > MAX) return toast.error("That file is over 10 MB.");
    setFile(f);
    setShowPeople(true);
  };

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <div
      className={`cmd ${drag ? "drag" : ""} ${rec ? "recording" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        takeFile(e.dataTransfer.files?.[0]);
      }}
    >
      {rec ? (
        <div className="cmd-rec">
          <span className="rec-dot" />
          <span className="mono">Listening · {secs.toFixed(1)}s</span>
          <canvas ref={canvas} className="cmd-wave" />
        </div>
      ) : (
        <textarea
          className="cmd-input"
          value={text}
          rows={2}
          placeholder={EXAMPLES[ex]}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
          }}
          disabled={busy}
        />
      )}

      {file && (
        <div className="chips">
          <span className="chip file">
            📄 {file.name} <em className="mono">{(file.size / 1024).toFixed(0)} KB</em>
            <button onClick={() => setFile(null)} aria-label="Remove file">✕</button>
          </span>
        </div>
      )}

      {showPeople && (
        <div className="people">
          <span className="mono muted">{file ? "Who should this go to?" : "Include"}</span>
          {contacts.map((c) => (
            <button key={c.id} className={`person ${selected.includes(c.id) ? "on" : ""}`} onClick={() => toggle(c.id)}>
              {c.name.split(" ")[0]} <em>{c.role}</em>
            </button>
          ))}
        </div>
      )}

      <div className="cmd-actions">
        <div className="cmd-left">
          <button className="icon-btn" onClick={() => fileInput.current?.click()} title="Attach PDF, TXT or MD (max 10 MB)" disabled={busy || rec}>
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M21 11.5l-8.6 8.6a5 5 0 01-7.1-7.1l8.6-8.6a3.5 3.5 0 015 5l-8.6 8.6a2 2 0 01-2.8-2.8l7.9-7.9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
          </button>
          <input ref={fileInput} type="file" accept=".pdf,.txt,.md" hidden onChange={(e) => takeFile(e.target.files?.[0])} />
          <button className="link-btn" onClick={() => setShowPeople((s) => !s)}>
            {showPeople ? "Hide people" : "Pick people"}
          </button>
          <span className="hint mono">⌘ + Enter to plan</span>
        </div>
        <div className="cmd-right">
          <button className={`mic ${rec ? "on" : ""}`} onClick={rec ? stopRec : startRec} disabled={busy} aria-label={rec ? "Stop recording" : "Record a voice command"}>
            {rec ? <span className="stop" /> : (
              <svg viewBox="0 0 24 24" width="20" height="20"><rect x="9" y="3" width="6" height="12" rx="3" fill="currentColor" /><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" /></svg>
            )}
          </button>
          <button className="pill solid go" onClick={() => void submit()} disabled={busy || rec}>
            <span className="pill-in" data-t={busy ? "Planning…" : "Plan calls"}>{busy ? "Planning…" : "Plan calls"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
