"use client";

/** Raw microphone capture at 16 kHz mono (what Whisper and the AI audio endpoints want). */
export type Capture = {
  analyser: AnalyserNode;
  seconds: () => number;
  /** Last `maxSecs` seconds as 16 kHz mono samples (cheap enough to call every second). */
  tail: (maxSecs: number) => Float32Array;
  /** Stop capturing and return everything recorded. */
  stop: () => Float32Array;
};

const RATE = 16000;

function resample(input: Float32Array, from: number): Float32Array {
  if (from === RATE) return input;
  const ratio = from / RATE;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const p = i * ratio;
    const i0 = Math.floor(p);
    const f = p - i0;
    out[i] = input[i0] * (1 - f) + (input[i0 + 1] ?? input[i0]) * f;
  }
  return out;
}

export async function startCapture(stream: MediaStream): Promise<Capture> {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.6;
  src.connect(analyser);

  const code = "class P extends AudioWorkletProcessor{process(i){const c=i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('a11-pcm',P)";
  const url = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
  await ctx.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const node = new AudioWorkletNode(ctx, "a11-pcm");
  const chunks: Float32Array[] = [];
  let total = 0;
  node.port.onmessage = (e: MessageEvent<Float32Array>) => {
    chunks.push(e.data);
    total += e.data.length;
  };
  const mute = ctx.createGain();
  mute.gain.value = 0;
  src.connect(node);
  node.connect(mute).connect(ctx.destination);
  const rate = ctx.sampleRate;

  const gather = (maxSamples: number) => {
    const n = Math.min(total, maxSamples);
    const out = new Float32Array(n);
    let pos = n;
    for (let i = chunks.length - 1; i >= 0 && pos > 0; i--) {
      const c = chunks[i];
      const take = Math.min(c.length, pos);
      out.set(c.subarray(c.length - take), pos - take);
      pos -= take;
    }
    return out;
  };

  return {
    analyser,
    seconds: () => total / rate,
    tail: (maxSecs) => resample(gather(Math.floor(maxSecs * rate)), rate),
    stop: () => {
      const all = resample(gather(total), rate);
      node.port.onmessage = null;
      node.disconnect();
      src.disconnect();
      void ctx.close();
      return all;
    },
  };
}

/** 16 kHz mono 16-bit WAV: the one format every AI audio endpoint accepts. */
export function encodeWav16k(pcm: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  str(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([view], { type: "audio/wav" });
}

export function rms(a: Float32Array) {
  if (!a.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * a[i];
  return Math.sqrt(s / a.length);
}

/** Cut leading/trailing silence (keeps ~0.3 s around speech). Less audio means faster, more accurate transcription. */
export function trimSilence(pcm: Float32Array, threshold = 0.009): Float32Array {
  const win = 800; // 50 ms at 16 kHz
  const n = Math.floor(pcm.length / win);
  let first = -1;
  let last = -1;
  for (let i = 0; i < n; i++) {
    if (rms(pcm.subarray(i * win, (i + 1) * win)) > threshold) {
      if (first < 0) first = i;
      last = i;
    }
  }
  if (first < 0) return new Float32Array(0);
  const a = Math.max(0, (first - 6) * win);
  const b = Math.min(pcm.length, (last + 7) * win);
  return pcm.slice(a, b);
}
