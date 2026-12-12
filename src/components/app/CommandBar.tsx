"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, type Batch, type Contact } from "@/lib/client";
import { encodeWav16k, rms, startCapture, trimSilence, type Capture } from "@/lib/pcm";
import { loadWhisper, MODEL_MB, transcribe, useWhisper, whisperReady, type Lang } from "@/lib/whisper";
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
const MAX_FILE = 10 * 1024 * 1024;
const MAX_SECS = 40; // longest voice command
const LIVE_WINDOW = 28; // Whisper's context is 30 s; live captions look at the most recent 28 s
const QUIET = 0.006; // below this the microphone is basically silent: skip, so Whisper doesn't invent words
const HALLUCINATIONS = /^(thank you\.?|thanks( for watching)?\.?|you\.?|bye\.?|\.+|…)$/i;

export type PlanResult = { batch: Batch; unmatchedPeople: string[]; planner: string; requireConfirm: boolean };

export default function CommandBar({
  contacts,
  preselect,
  onPlanned,
}: {
  contacts: Contact[];
  preselect?: string | null;
  onPlanned: (r: PlanResult) => void;
}) {
  const { integrations } = useProfile();
  const aiOn = Boolean(integrations?.gemini); // an AI key is set: usable as a backup transcriber
  const whisper = useWhisper();

  const [text, setText] = useState("");
  const [ex, setEx] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<string[]>(preselect ? [preselect] : []);
  const [showPeople, setShowPeople] = useState(Boolean(preselect));
  const [busy, setBusy] = useState(false);
  const [busyMsg, setBusyMsg] = useState("Planning…");
  const [drag, setDrag] = useState(false);
  const [rec, setRec] = useState(false);
  const [starting, setStarting] = useState(false);
  const [caption, setCaption] = useState("");
  const [lang, setLang] = useState<Lang>("english");

  const capture = useRef<Capture | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef(0);
  const timers = useRef<{ live?: ReturnType<typeof setInterval>; max?: ReturnType<typeof setTimeout> }>({});
  const liveBusy = useRef(false);
  const lastLive = useRef<{ text: string; covered: number } | null>(null);
  const langRef = useRef<Lang>("english");
  const canvas = useRef<HTMLCanvasElement>(null);
  const timeEl = useRef<HTMLElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    const saved = localStorage.getItem("a11_lang");
    if (saved === "hindi" || saved === "english") {
      setLang(saved);
      langRef.current = saved;
    }
  }, []);

  // People who have used voice before get the (cached) model warmed up while the page is idle, so Speak is instant.
  useEffect(() => {
    if (!localStorage.getItem("a11_voice_used")) return;
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return;
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const saved = localStorage.getItem("a11_lang") === "hindi" ? "hindi" : "english";
    const run = () => void loadWhisper(saved).catch(() => null);
    if (idle) idle(run, { timeout: 6000 });
    else setTimeout(run, 2500);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setEx((e) => (e + 1) % EXAMPLES.length), 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (preselect) {
      setSelected([preselect]);
      setShowPeople(true);
    }
  }, [preselect]);

  /** Send a command to the planner: typed/dictated text, an uploaded WAV, or both with a document. */
  const submit = useCallback(
    async (opts: { spoken?: string; audio?: Blob } = {}) => {
      const cmd = (opts.spoken ?? text).trim();
      if (!cmd && !opts.audio && !file) {
        toast.error("Say or type a command first.");
        return;
      }
      const fd = new FormData();
      if (cmd) fd.append("textCommand", cmd);
      if (opts.spoken) fd.append("voice", "1"); // dictated: the planner fixes mis-hearings using your contacts
      if (opts.audio) fd.append("audio", new File([opts.audio], "command.wav", { type: "audio/wav" }));
      if (file) fd.append("document", file);
      fd.append("selectedContactIds", JSON.stringify(selected));
      setBusyMsg(opts.audio ? "Transcribing…" : "Planning…");
      setBusy(true);
      try {
        const r = await api<PlanResult>("/api/plan", { method: "POST", body: fd });
        onPlanned(r);
        setText("");
        setFile(null);
        setCaption("");
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [text, file, selected, onPlanned],
  );

  /* ------------------------------ voice ------------------------------ */

  const cleanup = useCallback(() => {
    cancelAnimationFrame(raf.current);
    clearInterval(timers.current.live);
    clearTimeout(timers.current.max);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  /** Live captions: every second, transcribe the most recent audio in the background worker. */
  const liveTick = useCallback(async () => {
    const c = capture.current;
    if (!c || liveBusy.current || !whisperReady(langRef.current) || c.seconds() < 0.9) return;
    const win = trimSilence(c.tail(LIVE_WINDOW));
    if (win.length < 16000 * 0.4) return;
    liveBusy.current = true;
    const covered = c.seconds();
    try {
      const t = await transcribe(win, langRef.current);
      if (capture.current && t && !HALLUCINATIONS.test(t)) {
        lastLive.current = { text: t, covered };
        setCaption(covered > LIVE_WINDOW ? `… ${t}` : t);
      }
    } catch {
      /* the final pass below reports problems */
    } finally {
      liveBusy.current = false;
    }
  }, []);

  const startRec = async () => {
    if (starting || rec) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("This browser can't record audio. Type the command instead.");
      return;
    }
    setStarting(true); // instant feedback while the browser asks for the microphone
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      setStarting(false);
      toast.error("Microphone access was blocked. Allow it in the browser's site settings, or type instead.");
      return;
    }
    try {
      stream.current = s;
      capture.current = await startCapture(s);
    } catch {
      cleanup();
      setStarting(false);
      toast.error("Couldn't start the microphone. Try again, or type the command.");
      return;
    }
    void loadWhisper(langRef.current).catch(() => null); // first time: downloads the speech model while you talk (cached afterwards)
    setCaption("");
    lastLive.current = null;
    setRec(true);
    setStarting(false);

    // waveform: sized once, ~30 fps, written to the canvas only (no React work per frame)
    const an = capture.current.analyser;
    const buf = new Uint8Array(an.fftSize);
    const BARS = 48;
    const t0 = performance.now();
    let last = 0;
    let lastSec = -1;
    let frame = 0;
    let dims = { w: 0, h: 0 };
    const draw = (now: number) => {
      raf.current = requestAnimationFrame(draw);
      if (now - last < 33) return;
      last = now;
      const sec = Math.floor((now - t0) / 1000);
      if (sec !== lastSec && timeEl.current) {
        lastSec = sec;
        timeEl.current.textContent = String(sec);
      }
      const c = canvas.current;
      if (!c) return;
      if (frame++ % 30 === 0 || !dims.w) {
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
    raf.current = requestAnimationFrame(draw);
    timers.current.live = setInterval(() => void liveTick(), 1000);
    timers.current.max = setTimeout(() => stopRef.current(), MAX_SECS * 1000);
  };

  const stopRec = async () => {
    const c = capture.current;
    if (!c) return;
    capture.current = null;
    cleanup();
    setRec(false);
    const all = c.stop();
    const pcm = trimSilence(all); // only the speech: faster and fewer made-up words
    if (all.length < 16000 * 0.5 || pcm.length < 16000 * 0.4) {
      toast.error(all.length < 16000 * 0.5 ? "That was too short. Hold on a little longer while you speak." : "I couldn't hear anything. Check your microphone and try again.");
      setCaption("");
      return;
    }
    setBusyMsg("Transcribing…");
    setBusy(true);
    try {
      if (whisperReady(langRef.current)) {
        // Wait out any live pass first (it may already cover everything you said).
        while (liveBusy.current) await new Promise((r) => setTimeout(r, 60));
        const total = all.length / 16000;
        const live = lastLive.current;
        const said =
          live && total <= LIVE_WINDOW && total - live.covered < 0.8
            ? live.text.trim() // the live caption is current: no second pass needed
            : (
                await Promise.race([
                  transcribe(new Float32Array(pcm), langRef.current),
                  new Promise<string>((_, rej) => setTimeout(() => rej(new Error("Transcription is taking too long.")), 30_000)),
                ])
              ).trim();
        if (said && !HALLUCINATIONS.test(said)) {
          localStorage.setItem("a11_voice_used", "1");
          setBusy(false);
          await submit({ spoken: said });
          return;
        }
        toast.error("I didn't catch that. Try again a little closer to the microphone, or type it.");
      } else if (aiOn) {
        setBusy(false);
        await submit({ audio: encodeWav16k(pcm) }); // model still downloading: the AI transcribes the audio instead
        return;
      } else {
        toast.error("The speech model is still downloading. Try again in a moment, or type the command.");
      }
    } catch (e) {
      if (aiOn) {
        setBusy(false);
        await submit({ audio: encodeWav16k(pcm) });
        return;
      }
      toast.error((e as Error).message || "Transcription failed. Type the command instead.");
    }
    setBusy(false);
    setCaption("");
  };
  stopRef.current = () => void stopRec();

  // release the microphone if the page is left mid-recording
  useEffect(
    () => () => {
      cleanup();
      capture.current?.stop();
      capture.current = null;
    },
    [cleanup],
  );

  /* ------------------------------ files & people ------------------------------ */

  const takeFile = (f?: File | null) => {
    if (!f) return;
    if (!/\.(pdf|txt|md)$/i.test(f.name)) return toast.error("Attach a PDF, TXT or MD file.");
    if (f.size > MAX_FILE) return toast.error("That file is over 10 MB.");
    setFile(f);
    setShowPeople(true);
  };
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const empty = !text.trim() && !file && !rec;
  const pickLang = () => {
    const next: Lang = lang === "english" ? "hindi" : "english";
    setLang(next);
    langRef.current = next;
    localStorage.setItem("a11_lang", next);
  };

  const modelLine =
    whisper.status === "loading"
      ? whisper.progress >= 99
        ? "Preparing the voice model…"
        : `Downloading the ${lang === "hindi" ? "Hindi " : ""}voice model (${MODEL_MB[lang]} MB, first time only)… ${whisper.progress}%`
      : whisper.status === "error"
        ? aiOn
          ? "Live captions unavailable; the AI will transcribe when you stop."
          : "Voice model couldn't load. Type the command instead."
        : "";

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
              <span className="rec-time">
                Listening <b ref={timeEl}>0</b>s
              </span>
              <canvas ref={canvas} className="composer-wave" />
            </div>
            <p className="live-caption" aria-live="polite">
              {caption || (whisperReady(lang) ? "Start speaking…" : "Listening…")}
            </p>
            {modelLine && <p className="muted small">{modelLine}</p>}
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
            <button onClick={() => setFile(null)} aria-label="Remove file">
              ✕
            </button>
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
            <button
              className={`tool ${rec ? "rec" : ""}`}
              onClick={rec ? () => void stopRec() : startRec}
              onPointerEnter={() => void loadWhisper(langRef.current).catch(() => null)}
              onFocus={() => void loadWhisper(langRef.current).catch(() => null)}
              disabled={busy || starting}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                <rect x="9" y="3" width="6" height="12" rx="3" fill="currentColor" />
                <path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
              </svg>
              {rec ? "Stop & plan" : starting ? "Starting mic…" : "Speak"}
            </button>
            {!rec && (
              <button className="tool" onClick={pickLang} title="Language you will speak in" aria-label={`Speaking language: ${lang === "hindi" ? "Hindi" : "English"}. Click to switch.`}>
                {lang === "hindi" ? "हिन्दी" : "English"}
              </button>
            )}
            <button className="tool" onClick={() => fileInput.current?.click()} disabled={busy || rec} title="PDF, TXT or MD, up to 10 MB">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                <path d="M21 11.5l-8.6 8.6a5 5 0 01-7.1-7.1l8.6-8.6a3.5 3.5 0 015 5l-8.6 8.6a2 2 0 01-2.8-2.8l7.9-7.9" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
              </svg>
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
