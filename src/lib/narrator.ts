"use client";

/**
 * Audio engine for the story.
 * - Score: original trailer bed (100 BPM loop) + one-shots (riser, braam, hit), sample-accurate via Web Audio.
 * - Narration: pre-rendered neural-voice clips with per-word timings (src/lib/timings.json).
 *   Swap the clips for ElevenLabs renders of a cloned voice later; re-run the timing script.
 * Muting keeps playback running silently, so the story keeps its timing.
 */
export const BPM = 100;
export const BEAT = 60 / BPM;

type FX = "riser" | "braam" | "hit";

export class Narrator {
  muted = false;
  onLevel: ((v: number) => void) | null = null;

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private fxGain: GainNode | null = null;
  private buffers: Partial<Record<"bed" | FX, AudioBuffer>> = {};
  private bedSrc: AudioBufferSourceNode | null = null;
  private bedStart = 0;
  private voice: HTMLAudioElement | null = null;
  private analyser: AnalyserNode | null = null;
  private token = 0;
  private raf = 0;
  private loading: Promise<void> | null = null;

  /** Call from a user gesture. Returns when the score is decoded. */
  init(preload: string[] = []): Promise<void> {
    if (this.loading) {
      void this.ctx?.resume();
      return this.loading;
    }
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    void ctx.resume();
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);

    const bedGain = ctx.createGain();
    bedGain.gain.value = 0;
    bedGain.connect(master);
    const fxGain = ctx.createGain();
    fxGain.gain.value = 1;
    fxGain.connect(master);

    const voice = new Audio();
    voice.preload = "auto";
    voice.crossOrigin = "anonymous";
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    const vg = ctx.createGain();
    vg.gain.value = 1.35;
    ctx.createMediaElementSource(voice).connect(analyser).connect(vg).connect(master);

    Object.assign(this, { ctx, master, bedGain, fxGain, voice, analyser });
    this.meter();
    preload.forEach((u) => void fetch(u).catch(() => null));

    const load = async (k: "bed" | FX) => {
      const r = await fetch(`/audio/${k}.mp3`);
      this.buffers[k] = await ctx.decodeAudioData(await r.arrayBuffer());
    };
    this.loading = Promise.all((["bed", "riser", "braam", "hit"] as const).map(load)).then(() => undefined);
    return this.loading;
  }

  get now() {
    return this.ctx?.currentTime ?? 0;
  }

  /** True when the audio clock is actually advancing (false if the browser blocked audio). */
  async ensureRunning(): Promise<boolean> {
    const ctx = this.ctx;
    if (!ctx) return false;
    try {
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 800))]);
    } catch {}
    return ctx.state === "running";
  }

  private meter() {
    const a = this.analyser;
    if (!a) return;
    const buf = new Uint8Array(a.fftSize);
    let last = 0;
    const tick = () => {
      a.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.min(1, Math.sqrt(sum / buf.length) * 5);
      if (Math.abs(rms - last) > 0.02) {
        last = rms;
        this.onLevel?.(rms);
      }
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  private ramp(g: GainNode | null, to: number, secs: number, at = this.now) {
    if (!g) return;
    g.gain.cancelScheduledValues(at);
    g.gain.setValueAtTime(g.gain.value, at);
    g.gain.linearRampToValueAtTime(to, at + secs);
  }

  /** Play a one-shot at an absolute AudioContext time (default: now). */
  fx(name: FX, gain = 1, at = this.now) {
    const b = this.buffers[name];
    if (!b || !this.ctx || !this.fxGain) return;
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(this.fxGain);
    s.start(Math.max(at, this.now));
  }

  /** Start the looping bed at an absolute time. Returns that time (the beat grid origin). */
  startBed(at = this.now, level = 0.9) {
    const b = this.buffers.bed;
    if (!b || !this.ctx || !this.bedGain || this.bedSrc) return this.bedStart;
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.loop = true;
    const loopLen = 8 * 4 * BEAT; // 8 bars
    s.loopStart = Math.max(0, b.duration - loopLen);
    s.loopEnd = b.duration;
    s.connect(this.bedGain);
    s.start(at);
    this.bedGain.gain.setValueAtTime(0, at);
    this.bedGain.gain.linearRampToValueAtTime(level, at + 0.05);
    this.bedSrc = s;
    this.bedStart = at;
    return at;
  }

  bed(level: number, secs = 0.6) {
    this.ramp(this.bedGain, level, secs);
  }

  /** Next beat time on the bed's grid at or after `t`. */
  nextBeat(t = this.now) {
    if (!this.bedSrc) return t;
    const k = Math.ceil((t - this.bedStart) / BEAT - 1e-3);
    return this.bedStart + Math.max(0, k) * BEAT;
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.ramp(this.master, m ? 0 : 1, 0.4);
  }

  /** Current position inside the narration clip, in seconds (-1 when idle). */
  voiceTime() {
    const v = this.voice;
    return v && !v.paused ? v.currentTime : -1;
  }

  stop() {
    this.token++;
    if (this.voice) {
      this.voice.pause();
      this.voice.onended = null;
    }
  }

  static estimate(text: string) {
    return 900 + text.split(/\s+/).length * 340;
  }

  /** Play a narration clip. Resolves true when done, false if cancelled. */
  speak(url: string, text: string, duck = 0.4): Promise<boolean> {
    this.stop();
    const id = ++this.token;
    const v = this.voice;
    return new Promise((resolve) => {
      const done = () => {
        if (id !== this.token) return resolve(false);
        resolve(true);
      };
      if (!v) {
        setTimeout(done, Narrator.estimate(text));
        return;
      }
      this.bed(duck, 0.35);
      v.src = url;
      v.currentTime = 0;
      v.onended = done;
      v.onerror = () => setTimeout(done, Narrator.estimate(text));
      v.play().catch(() => setTimeout(done, Narrator.estimate(text)));
      setTimeout(() => {
        if (id === this.token && v.paused) done();
      }, Narrator.estimate(text) * 3 + 4000);
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.stop();
    try {
      this.bedSrc?.stop();
    } catch {}
    void this.ctx?.close();
  }
}
