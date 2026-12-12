"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Tiny stale-while-revalidate cache. Navigating back to a page shows the last data instantly,
 * then refreshes it in the background. Identical in-flight requests are shared.
 */
type Entry = { data: unknown; at: number };
const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

export const peek = <T,>(key: string) => store.get(key)?.data as T | undefined;
export const put = (key: string, data: unknown) => store.set(key, { data, at: Date.now() });
export const drop = (...keys: string[]) => keys.forEach((k) => store.delete(k));

export function useCached<T>(key: string, fetcher: () => Promise<T>, ttl = 20_000) {
  const [data, setData] = useState<T | undefined>(() => peek<T>(key));
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  const reload = useCallback(async () => {
    let p = inflight.get(key) as Promise<T> | undefined;
    if (!p) {
      p = fetchRef.current().finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    try {
      const d = await p;
      put(key, d);
      setData(d);
    } catch {}
  }, [key]);

  useEffect(() => {
    const e = store.get(key);
    if (e) setData(e.data as T);
    if (!e || Date.now() - e.at > ttl) void reload();
  }, [key, ttl, reload]);

  return { data, reload };
}
