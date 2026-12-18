"use client";
// Minimal stale-while-revalidate store (no dependency): shared cache per key, polling,
// refetch on focus/reconnect, pause while the tab is hidden, manual invalidation.
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { ApiError } from "./api";

type Entry<T> = { data?: T; error?: ApiError; loading: boolean; updatedAt: number; inflight?: Promise<void> };

const cache = new Map<string, Entry<unknown>>();
const listeners = new Map<string, Set<() => void>>();
const fetchers = new Map<string, () => Promise<unknown>>();

const EMPTY: Entry<unknown> = { loading: true, updatedAt: 0 };

function emit(key: string) {
  listeners.get(key)?.forEach((l) => l());
}

function set(key: string, patch: Partial<Entry<unknown>>) {
  cache.set(key, { ...(cache.get(key) ?? EMPTY), ...patch });
  emit(key);
}

async function run(key: string) {
  const f = fetchers.get(key);
  if (!f) return;
  const cur = cache.get(key);
  if (cur?.inflight) return cur.inflight;
  const p = (async () => {
    set(key, { loading: true });
    try {
      const data = await f();
      set(key, { data, error: undefined, loading: false, updatedAt: Date.now(), inflight: undefined });
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, "unknown", String(e));
      set(key, { error: err, loading: false, inflight: undefined });
    }
  })();
  cache.set(key, { ...(cache.get(key) ?? EMPTY), inflight: p });
  return p;
}

/** Refetch every mounted query whose key starts with one of the prefixes. */
export function invalidate(...prefixes: string[]) {
  for (const key of fetchers.keys()) {
    if (!listeners.get(key)?.size) continue; // only refetch what is on screen; the rest refetches on mount
    if (prefixes.some((p) => key === p || key.startsWith(p + ":"))) void run(key);
    else continue;
  }
  for (const key of cache.keys()) {
    if (!listeners.get(key)?.size && prefixes.some((p) => key === p || key.startsWith(p + ":"))) {
      cache.set(key, { ...(cache.get(key) ?? EMPTY), updatedAt: 0 });
    }
  }
}

/** Optimistically replace cached data for a key. */
export function setData<T>(key: string, updater: (prev: T | undefined) => T | undefined) {
  const cur = cache.get(key) as Entry<T> | undefined;
  set(key, { data: updater(cur?.data) });
}

export function useQuery<T>(key: string | null, fetcher: () => Promise<T>, opts: { interval?: number } = {}) {
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const subscribe = useCallback(
    (cb: () => void) => {
      if (!key) return () => {};
      let set = listeners.get(key);
      if (!set) listeners.set(key, (set = new Set()));
      set.add(cb);
      return () => {
        set!.delete(cb);
      };
    },
    [key],
  );
  const snap = useSyncExternalStore(
    subscribe,
    () => (key ? cache.get(key) ?? EMPTY : EMPTY) as Entry<T>,
    () => EMPTY as Entry<T>,
  );

  useEffect(() => {
    if (!key) return;
    fetchers.set(key, () => fetcherRef.current());
    const cur = cache.get(key);
    if (!cur || (!cur.inflight && Date.now() - cur.updatedAt > 2000)) void run(key);
    const onFocus = () => document.visibilityState === "visible" && run(key);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    let timer: ReturnType<typeof setInterval> | undefined;
    if (opts.interval) {
      timer = setInterval(() => {
        if (document.visibilityState === "visible") void run(key);
      }, opts.interval);
    }
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      if (timer) clearInterval(timer);
    };
  }, [key, opts.interval]);

  const refetch = useCallback(() => (key ? run(key) : Promise.resolve()), [key]);
  return { data: snap.data, error: snap.error, loading: snap.loading && snap.data === undefined, refreshing: snap.loading, refetch };
}
