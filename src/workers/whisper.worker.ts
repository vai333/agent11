/// <reference lib="webworker" />
/**
 * Runs Whisper (speech-to-text) off the main thread so the page stays smooth while it transcribes.
 * Model files download once from Hugging Face and are kept in the browser cache.
 */
import { pipeline, env } from "@huggingface/transformers";

env.allowLocalModels = false;
env.useBrowserCache = true;

type Req = { type: "load"; model: string } | { type: "run"; id: number; audio: Float32Array; language: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let asr: any = null;
let loaded = "";
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);

self.onmessage = async (e: MessageEvent<Req>) => {
  const m = e.data;
  try {
    if (m.type === "load") {
      if (asr && loaded === m.model) return post({ type: "ready" });
      if (asr) {
        try {
          await asr.dispose?.();
        } catch {}
        asr = null;
        loaded = "";
      }
      const files: Record<string, { loaded: number; total: number }> = {};
      let best = 0;
      asr = await pipeline("automatic-speech-recognition", m.model, {
        dtype: "q8",
        device: "wasm",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        progress_callback: (p: any) => {
          if (p?.status === "progress" && p.file && p.total) {
            files[p.file] = { loaded: p.loaded, total: p.total };
            const l = Object.values(files).reduce((a, f) => a + f.loaded, 0);
            const t = Object.values(files).reduce((a, f) => a + f.total, 0);
            best = Math.max(best, Math.min(99, Math.round((l / t) * 100)));
            post({ type: "progress", pct: best });
          }
        },
      });
      loaded = m.model;
      post({ type: "ready" });
    } else if (m.type === "run") {
      const out = await asr(m.audio, { language: m.language, task: "transcribe", chunk_length_s: 30, stride_length_s: 5 });
      const text = (Array.isArray(out) ? out[0]?.text : out?.text) ?? "";
      post({ type: "result", id: m.id, text: String(text).trim() });
    }
  } catch (err) {
    post({ type: "error", id: (m as { id?: number }).id, message: String((err as Error)?.message ?? err) });
  }
};
