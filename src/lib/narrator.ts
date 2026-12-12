"use client";

/**
 * Audio engine for the story.
 * - Narration: pre-rendered neural-voice clips (public/audio/*.mp3).
 *   Swap these files for ElevenLabs renders of your cloned voice later; no code change needed.
 * - Score: original cinematic loop that ducks under the voice.
 * - Hit: one-shot swell + boom for the title reveal.
 * Muting keeps playback running silently, so the story keeps its timing.
 */
export class Narrator {
  muted = false;
  onLevel: ((v: number) => void) | null = null;

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private scoreGain: GainNode | null = null;
  private score: HTMLAudioElement | null = null;
  private voice: HTMLAudioElement | null = null;
  private analyser: AnalyserNode | null = null;
  private token = 0;
  private raf = 0;
  private ready = false;

  /** Must be called from a user gesture (click). Safe to call repeatedly. */
  init(preload: string[] = []) {
    if (this.ready || typeof window === "undefined") {
      void this.ctx?.resume();
      return;
    }
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 1;
    master.connect(ctx.destination);

    const score = new Audio("/audio/score.mp3");
    score.loop = true;
    score.preload = "auto";
    score.crossOrigin = "anonymous";
    const scoreGain = ctx.createGain();
    scoreGain.gain.value = 0;
    ctx.createMediaElementSource(score).connect(scoreGain).connect(master);

    const voice = new Audio();
    voice.preload = "auto";
    voice.crossOrigin = "anonymous";
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 1.15;
    ctx.createMediaElementSource(voice).connect(analyser).connect(voiceGain).connect(master);

    Object.assign(this, { ctx, master, score, scoreGain, voice, analyser, ready: true });
    void ctx.resume();
    // warm the cache so clips start instantly
    preload.forEach((u) => void fetch(u).catch(() => null));
    this.meter();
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

  private ramp(g: GainNode | null, to: number, secs: number) {
    if (!g || !this.ctx) return;
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(to, t + secs);
  }

  startScore() {
    if (!this.score) return;
    void this.score.play().catch(() => null);
    this.ramp(this.scoreGain, 0.5, 2.5);
  }

  hit() {
    if (!this.ctx || !this.master) return;
    const a = new Audio("/audio/hit.mp3");
    a.crossOrigin = "anonymous";
    const g = this.ctx.createGain();
    g.gain.value = 0.9;
    this.ctx.createMediaElementSource(a).connect(g).connect(this.master);
    void a.play().catch(() => null);
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.ramp(this.master, m ? 0 : 1, 0.6);
  }

  stop() {
    this.token++;
    if (this.voice) {
      this.voice.pause();
      this.voice.onended = null;
    }
    this.ramp(this.scoreGain, this.score && !this.score.paused ? 0.5 : 0, 1.2);
  }

  static estimate(text: string) {
    return 900 + text.split(/\s+/).length * 340;
  }

  /** Play a narration clip. Resolves true when done, false if cancelled. */
  speak(url: string, text: string): Promise<boolean> {
    this.stop();
    const id = ++this.token;
    const v = this.voice;
    return new Promise((resolve) => {
      const done = () => {
        if (id !== this.token) return resolve(false);
        this.ramp(this.scoreGain, 0.5, 1.4);
        setTimeout(() => resolve(id === this.token), 450);
      };
      if (!v) {
        setTimeout(() => resolve(id === this.token), Narrator.estimate(text));
        return;
      }
      this.ramp(this.scoreGain, 0.22, 0.5); // duck the score under the voice
      v.src = url;
      v.currentTime = 0;
      v.onended = done;
      v.onerror = () => setTimeout(done, Narrator.estimate(text));
      v.play().catch(() => setTimeout(done, Narrator.estimate(text)));
      // safety net
      setTimeout(() => {
        if (id === this.token && !v.ended && v.paused) done();
      }, Narrator.estimate(text) * 3 + 4000);
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.stop();
    this.score?.pause();
    void this.ctx?.close();
  }
}
