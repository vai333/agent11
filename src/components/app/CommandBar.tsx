"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, type Batch, type Contact } from "@/lib/client";
import { toWav16k } from "@/lib/wav";
import { useProfile } from "./AppShell";

const EXAMPLES = [
  "Call Abhinav for the case update, ask the CFO about last week's outage, and have marketing explain the sales dip.",
  "Mummy ko pucho khane mein kya bana hai aur papa ka evening plan jaan lo.",
  "Ask Meera what the outage cost us and when the fix ships.",
];
const SUGGESTIONS = [
  { label: "Case update from my lawyer", text: "Call my lawyer and ask for the latest update on the case." },
  { label: "Ask the CFO and marketing", text: "Ask the CFO about last week's outage, and have marketing explain the sales dip." },
  { label: "Check in with family", text: "Mummy ko pucho khane mein kya bana hai aur papa ka evening plan jaan lo." },
];
const MAX = 10 * 1024 * 1024;

/* Minimal typing for the browser's built-in speech recognition (Chrome, Edge, Safari). */
type SpeechResultList = { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } };
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: SpeechResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
const getRecognition = (): (new () => Recognition) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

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
  const { integrations } = useProfile();
  const serverStt = Boolean(integrations?.gemini); // an AI key is configured: transcribe with Gemini
  const [starting, setStarting] = useState(false);
  const [busyMsg, setBusyMsg] = useState("Planning…");
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heard = useRef("");
  const [caption, setCaption] = useState("");
  const [lang, setLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [canListen, setCanListen] = useState(false);
  const recog = useRef<Recognition | null>(null);
  const finalText = useRef("");
  const stopping = useRef(false);
  const timeEl = useRef<HTMLElement>(null);
  const [drag, setDrag] = useState(false);
  const mediaRef = useRef<{ mr: MediaRecorder | null; stream: MediaStream; ctx: AudioContext; raf: number; t: number } | null>(null);
  const chunks = useRef<Blob[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCanListen(Boolean(getRecognition()));
    const saved = localStorage.getItem("a11_lang");
    if (saved === "hi-IN" || saved === "en-IN") setLang(saved);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setEx((e) => (e + 1) % EXAMPLES.length), 4200);
    return () => clearInterval(t);
  }, []);

  // Release the microphone if the page is left mid-recording (and don't submit that partial audio).
  useEffect(
    () => () => {
      const m = mediaRef.current;
      if (!m) return;
      cancelAnimationFrame(m.raf);
      if (recog.current) {
        stopping.current = false;
        recog.current.onend = null;
        recog.current.abort();
        recog.current = null;
      }
      if (m.mr) {
        m.mr.onstop = null;
        try {
          m.mr.stop();
        } catch {}
      }
      m.stream.getTracks().forEach((t) => t.stop());
      void m.ctx.close();
      mediaRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (preselect) {
      setSelected([preselect]);
      setShowPeople(true);
    }
  }, [preselect]);

  const submit = async (audio?: Blob, spoken?: string, fallback?: string) => {
    const cmd = (spoken ?? text).trim();
    if (!cmd && !audio && !file) {
      toast.error("Say or type a command first.");
      return;
    }
    const fd = new FormData();
    if (cmd) fd.append("textCommand", cmd);
    if (audio) fd.append("audio", new File([audio], `command.${audio.type.includes("wav") ? "wav" : audio.type.includes("mp4") ? "m4a" : "webm"}`, { type: audio.type }));
    if (file) fd.append("document", file);
    fd.append("selectedContactIds", JSON.stringify(selected));
    setBusyMsg(audio ? "Transcribing…" : "Planning…");
    setBusy(true);
    try {
      const r = await api<PlanResult>("/api/plan", { method: "POST", body: fd });
      onPlanned(r);
      setText("");
      setFile(null);
    } catch (e) {
      if (audio && fallback) {
        // AI transcription failed: fall back to what the browser heard
        toast.message("Used the browser's transcript instead.");
        setBusy(false);
        void submit(undefined, fallback);
        return;
      }
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const startRec = async () => {
    if (starting) return;
    const mime = pickMime();
    if (mime === null || !navigator.mediaDevices?.getUserMedia) {
      toast.error("This browser can't record audio. Type the command instead.");
      return;
    }
    let stream: MediaStream;
    setStarting(true); // instant feedback while the browser asks for the microphone
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setStarting(false);
      toast.error("Microphone access was blocked. Allow it in the browser's site settings, or type instead.");
      return;
    }
    setStarting(false);
    const SR = getRecognition();
    let mr: MediaRecorder | null = null;
    heard.current = "";
    if (SR) {
      // Live captions from the browser while you speak. With an AI key they are only a preview and a fallback;
      // without one they become the command.
      finalText.current = "";
      stopping.current = false;
      setCaption("");
      const r = new SR();
      r.continuous = true;
      r.interimResults = true;
      r.lang = lang;
      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finalText.current += `${res[0].transcript} `;
          else interim += res[0].transcript;
        }
        const line = `${finalText.current}${interim}`.trim();
        heard.current = line;
        setCaption(line);
      };
      r.onerror = (e) => {
        if (!serverStt && (e.error === "not-allowed" || e.error === "service-not-allowed")) toast.error("Speech recognition was blocked. Allow the microphone, or type instead.");
      };
      r.onend = () => {
        if (!stopping.current) {
          try {
            r.start(); // browsers end recognition after a pause; keep listening until the user stops
          } catch {}
          return;
        }
        recog.current = null;
        if (serverStt) return; // the recording below is sent to the AI instead
        const said = finalText.current.trim();
        if (said) void submit(undefined, said);
        else toast.error("I didn't catch that. Try again, a little closer to the microphone, or type it.");
      };
      recog.current = r;
      try {
        r.start();
      } catch {}
    }
    if (serverStt || !SR) {
      // Record real audio and send it to the AI for transcription + planning.
      mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      const rec = mr;
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = async () => {
        const raw = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        if (raw.size < 1200) {
          toast.error("That recording was empty. Hold the mic and speak for a second or two.");
          return;
        }
        await new Promise((r) => setTimeout(r, 350)); // let the last speech-recognition result land for the fallback
        const fallback = (finalText.current.trim() || heard.current).trim();
        try {
          void submit(await toWav16k(raw), undefined, fallback || undefined);
        } catch {
          if (fallback) void submit(undefined, fallback);
          else toast.error("I couldn't read that recording. Try again, or type it.");
        }
      };
      rec.start(250);
    }
    maxTimer.current = setTimeout(() => stopRecRef.current?.(), 90_000); // keep uploads small: 90 seconds max
    // waveform: light-weight loop. No React state per frame, canvas sized once, ~30 fps.
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    an.smoothingTimeConstant = 0.6;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const BARS = 48;
    const t0 = performance.now();
    let last = 0;
    let lastSec = -1;
    let frame = 0;
    let dims = { w: 0, h: 0 };
    const draw = (now: number) => {
      if (!mediaRef.current) return;
      mediaRef.current.raf = requestAnimationFrame(draw);
      if (now - last < 33) return; // cap at ~30 fps
      last = now;
      const sec = Math.floor((now - t0) / 1000);
      if (sec !== lastSec && timeEl.current) {
        lastSec = sec;
        timeEl.current.textContent = String(sec);
      }
      const c = canvas.current;
      if (!c) return;
      if (frame++ % 30 === 0 || !dims.w) {
        // measure rarely; only touch width/height when the size really changed
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(c.clientWidth * dpr);
        const h = Math.round(c.clientHeight * dpr);
        if (w && h && (w !== dims.w || h !== dims.h)) {
          c.width = w;
          c.height = h;
          dims = { w, h };
        }
      }
      if (!dims.w) return;
      const g = c.getContext("2d")!;
      an.getByteTimeDomainData(buf);
      g.clearRect(0, 0, dims.w, dims.h);
      g.fillStyle = "#8a5f12";
      const step = Math.floor(buf.length / BARS);
      const bw = dims.w / BARS;
      for (let i = 0; i < BARS; i++) {
        let peak = 0;
        for (let j = 0; j < step; j++) {
          const v = Math.abs(buf[i * step + j] - 128);
          if (v > peak) peak = v;
        }
        const bh = Math.max(4, (peak / 128) * dims.h * 1.8);
        g.fillRect(i * bw + 1, (dims.h - bh) / 2, Math.max(2, bw - 3), bh);
      }
    };
    mediaRef.current = { mr, stream, ctx, raf: 0, t: t0 };
    setRec(true);
    mediaRef.current.raf = requestAnimationFrame(draw);
  };

  const stopRecRef = useRef<(() => void) | null>(null);
  const stopRec = () => {
    if (maxTimer.current) clearTimeout(maxTimer.current);
    const m = mediaRef.current;
    if (!m) return;
    cancelAnimationFrame(m.raf);
    mediaRef.current = null;
    if (recog.current) {
      stopping.current = true;
      recog.current.stop(); // onend then submits what was heard
    }
    m.mr?.stop();
    m.stream.getTracks().forEach((t) => t.stop());
    void m.ctx.close();
    setRec(false);
  };
  stopRecRef.current = stopRec;

  const takeFile = (f?: File | null) => {
    if (!f) return;
    if (!/\.(pdf|txt|md)$/i.test(f.name)) return toast.error("Attach a PDF, TXT or MD file.");
    if (f.size > MAX) return toast.error("That file is over 10 MB.");
    setFile(f);
    setShowPeople(true);
  };

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const empty = !text.trim() && !file && !rec;
  return (
    <>
      <div
        className={`composer ${drag ? "drag" : ""} ${rec ? "recording" : ""}`}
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
          <div>
            <div className="composer-rec">
              <span className="rec-dot" />
              <span className="rec-time">Listening <b ref={timeEl}>0</b>s</span>
              <canvas ref={canvas} className="composer-wave" />
            </div>
            {canListen && (
              <p className="live-caption" aria-live="polite">
                {caption || "Start speaking…"}
              </p>
            )}
          </div>
        ) : (
          <textarea
            className="composer-input"
            value={text}
            rows={3}
            aria-label="Your command"
            placeholder={EXAMPLES[ex]}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
            }}
            disabled={busy}
          />
        )}

        {file && (
          <span className="attach">
            📄 {file.name} ({(file.size / 1024).toFixed(0)} KB)
            <button onClick={() => setFile(null)} aria-label="Remove file">✕</button>
          </span>
        )}

        {showPeople && (
          <div className="who-row">
            <span className="label">{file ? "Send to:" : "Include:"}</span>
            {contacts.map((c) => (
              <button key={c.id} className={`who-chip ${selected.includes(c.id) ? "on" : ""}`} onClick={() => toggle(c.id)}>
                {c.name.split(" ")[0]}
              </button>
            ))}
          </div>
        )}

        <div className="composer-bar">
          <div className="tools">
            <button className={`tool ${rec ? "rec" : ""}`} onClick={rec ? stopRec : startRec} disabled={busy || starting}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><rect x="9" y="3" width="6" height="12" rx="3" fill="currentColor" /><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
              {rec ? "Stop & plan" : starting ? "Starting mic…" : "Speak"}
            </button>
            {canListen && !rec && (
              <button
                className="tool"
                onClick={() => {
                  const next = lang === "en-IN" ? "hi-IN" : "en-IN";
                  setLang(next);
                  localStorage.setItem("a11_lang", next);
                }}
                title="Language you will speak in"
                aria-label={`Speaking language: ${lang === "hi-IN" ? "Hindi" : "English"}. Click to switch.`}
              >
                {lang === "hi-IN" ? "हिन्दी" : "English"}
              </button>
            )}
            <button className="tool" onClick={() => fileInput.current?.click()} disabled={busy || rec} title="PDF, TXT or MD, up to 10 MB">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M21 11.5l-8.6 8.6a5 5 0 01-7.1-7.1l8.6-8.6a3.5 3.5 0 015 5l-8.6 8.6a2 2 0 01-2.8-2.8l7.9-7.9" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>
              Attach file
            </button>
            <input ref={fileInput} type="file" accept=".pdf,.txt,.md" hidden onChange={(e) => takeFile(e.target.files?.[0])} />
            <button className={`tool ${showPeople ? "on" : ""}`} onClick={() => setShowPeople((v) => !v)} disabled={rec}>
              Choose people
            </button>
          </div>
          <button className="btn primary" onClick={() => void submit()} disabled={busy || rec}>
            {busy ? busyMsg : "Plan calls →"}
          </button>
        </div>
      </div>

      {empty && (
        <div className="suggest">
          <span>Try:</span>
          {SUGGESTIONS.map((s) => (
            <button key={s.label} onClick={() => setText(s.text)}>
              {s.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
