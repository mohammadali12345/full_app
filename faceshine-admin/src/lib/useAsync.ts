import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

/** Readable message from an API error (server `error` text when present). */
export function apiErrorMessage(err: unknown, fallback = "Something went wrong. Try again."): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string; message?: string } | undefined;
    if (data?.error) return data.error;
    if (data?.message) return data.message;
    if (err.code === "ECONNABORTED") return "The server took too long to answer.";
    if (!err.response) return "Can't reach the FaceShine server. Check your connection.";
    if (err.response.status === 403) return "This account does not have admin access.";
    if (err.response.status === 404) return "This feature is not available on the connected server.";
    return `Request failed (HTTP ${err.response.status}).`;
  }
  return err instanceof Error ? err.message : fallback;
}

/**
 * Loads data with loading / error state and a reload function. Stale responses (after deps change or
 * unmount) are ignored. Keeps the previous data while reloading so tables do not flash.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const v = await run();
      if (mine === seq.current) setData(v);
    } catch (e) {
      if (mine === seq.current) setError(apiErrorMessage(e));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    const counter = seq;
    void reload();
    return () => {
      counter.current++;
    };
  }, [reload]);

  return { data, error, loading, reload, setData };
}

/** Debounced copy of a value. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}
