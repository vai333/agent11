"use client";

import { useSyncExternalStore } from "react";

/**
 * Shared in-browser Whisper. One worker for the whole app, so the model loads once and survives page changes.
 * Nothing is downloaded until the first time someone uses voice.
 */
export type Lang = "english" | "hindi";
/** English: base (~77 MB). Hindi needs the larger model to write Devanagari instead of Urdu script (~250 MB, one time). */
export const MODELS: Record<Lang, string> = { english: "onnx-community/whisper-base", hindi: "onnx-community/whisper-small" };
export const MODEL_MB: Record<Lang, number> = { english: 77, hindi: 250 };

export type WhisperState = { status: "idle" | "loading" | "ready" | "error"; progress: number; model: string; error?: string };
let state: WhisperState = { status: "idle", progress: 0, model: "" };
const listeners = new Set<() => void>();
const set = (s: Partial<WhisperState>) => {
  state = { ...state, ...s };
  listeners.forEach((l) => l());
};

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { res: (t: string) => void; rej: (e: Error) => void }>();
let ready: Promise<void> | null = null;
let readyRes: (() => void) | null = null;
let readyRej: ((e: Error) => void) | null = null;

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("../workers/whisper.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<{ type: string; pct?: number; id?: number; text?: string; message?: string }>) => {
    const m = e.data;
    if (m.type === "progress") set({ progress: m.pct ?? 0 });
    else if (m.type === "ready") {
      set({ status: "ready", progress: 100 });
      readyRes?.();
    } else if (m.type === "result" && m.id != null) {
      pending.get(m.id)?.res(m.text ?? "");
      pending.delete(m.id);
    } else if (m.type === "error") {
      const err = new Error(m.message ?? "Speech model error");
      if (m.id != null && pending.has(m.id)) {
        pending.get(m.id)?.rej(err);
        pending.delete(m.id);
      } else {
        set({ status: "error", error: err.message });
        readyRej?.(err);
        ready = null;
        worker?.terminate();
        worker = null;
      }
    }
  };
  return worker;
}

export function loadWhisper(lang: Lang = "english"): Promise<void> {
  const model = MODELS[lang];
  if (state.status === "ready" && state.model === model) return Promise.resolve();
  if (ready && state.status === "loading" && state.model === model) return ready;
  set({ status: "loading", progress: 0, model, error: undefined });
  ready = new Promise<void>((res, rej) => {
    readyRes = res;
    readyRej = rej;
  });
  ready.catch(() => null);
  ensureWorker().postMessage({ type: "load", model });
  return ready;
}

export function transcribe(audio: Float32Array, language: Lang): Promise<string> {
  return new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ensureWorker().postMessage({ type: "run", id, audio, language }, [audio.buffer]);
  });
}

/** Ready with the model that matches this language? */
export const whisperReady = (lang: Lang = "english") => state.status === "ready" && state.model === MODELS[lang];

export function useWhisper(): WhisperState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state,
  );
}
