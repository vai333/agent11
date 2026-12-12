"use client";

/**
 * Narration + ambient score.
 * - Voice: browser speech synthesis (prefers an Indian-English voice). Later this can be
 *   swapped for pre-rendered ElevenLabs clips by giving `speak()` an audio URL.
 * - Score: a soft generated pad (Web Audio), no files needed.
 * When muted or unsupported, `speak()` still resolves after a natural reading time,
 * so the story keeps its rhythm.
 */
export class Narrator {
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private cancelToken = 0;
  private audioEl: HTMLAudioElement | null = null;
  onLevel: ((v: number) => void) | null = null;

  init() {
    if (typeof window === "undefined") return;
    this.pickVoice();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = () => this.pickVoice();
    }
    if (!this.ctx) this.startPad();
  }

  private pickVoice() {
    if (!("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;
    const score = (v: SpeechSynthesisVoice) => {
      let s = 0;
      if (/en[-_]IN/i.test(v.lang)) s += 50;
      if (/india|veena|rishi|neel|heera/i.test(v.name)) s += 20;
      if (/^en/i.test(v.lang)) s += 10;
      if (/google|natural|premium|enhanced|neural/i.test(v.name)) s += 8;
      if (/female|samantha|karen|moira|tessa|serena/i.test(v.name)) s += 3;
      return s;
    };
    this.voice = [...voices].sort((a, b) => score(b) - score(a))[0] ?? null;
  }

  private startPad() {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.05;
    lfoGain.gain.value = 400;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    // Cmaj9 voicing, gently detuned
    [130.81, 196.0, 246.94, 293.66, 329.63].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.detune.value = (i - 2) * 4;
      const g = ctx.createGain();
      g.gain.value = 0.09 / (1 + i * 0.4);
      o.connect(g).connect(filter);
      o.start();
    });
    filter.connect(master).connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
  }

  resume() {
    void this.ctx?.resume();
    this.fadePad(this.muted ? 0 : 0.22);
  }

  private fadePad(to: number) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(to, t + 1.5);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      if (this.audioEl) this.audioEl.muted = true;
    } else if (this.audioEl) {
      this.audioEl.muted = false;
    }
    this.fadePad(m ? 0 : 0.22);
  }

  stop() {
    this.cancelToken++;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    this.audioEl?.pause();
    this.onLevel?.(0);
  }

  /** Reading time when no voice is playing. */
  static estimate(text: string) {
    return 900 + text.split(/\s+/).length * 330;
  }

  /** Speak `text`. Resolves when finished (or after an estimate if silent). Resolves false if cancelled. */
  speak(text: string, audioUrl?: string): Promise<boolean> {
    this.stop();
    const token = ++this.cancelToken;
    const minTime = Narrator.estimate(text);
    const started = performance.now();

    const finish = (resolve: (v: boolean) => void) => {
      this.onLevel?.(0);
      const wait = Math.max(0, minTime * 0.6 - (performance.now() - started));
      setTimeout(() => resolve(token === this.cancelToken), wait + 350);
    };

    return new Promise((resolve) => {
      const silent = () => setTimeout(() => resolve(token === this.cancelToken), minTime);

      if (audioUrl && !this.muted) {
        const a = new Audio(audioUrl);
        this.audioEl = a;
        a.onended = () => finish(resolve);
        a.onerror = () => silent();
        a.play().catch(silent);
        this.onLevel?.(1);
        return;
      }

      if (this.muted || typeof window === "undefined" || !("speechSynthesis" in window)) {
        silent();
        return;
      }

      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.lang = this.voice?.lang ?? "en-IN";
      u.rate = 0.94;
      u.pitch = 1;
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        finish(resolve);
      };
      u.onstart = () => this.onLevel?.(1);
      u.onboundary = () => this.onLevel?.(1);
      u.onend = end;
      u.onerror = end;
      // Safety net: some browsers never fire onend.
      setTimeout(end, minTime * 2.5 + 2000);
      window.speechSynthesis.speak(u);
    });
  }
}
