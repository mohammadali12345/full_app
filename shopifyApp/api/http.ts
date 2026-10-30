// api/http.ts
import { ENV } from "@/config/env";
import { storage, KEYS } from "@/utils/storage";
import { fetchWithRetry, getUserFriendlyErrorMessage, isRetryableError } from "@/utils/network";
import { logger } from "@/utils/logger";

/** Thrown from apiFetch; keeps HTTP status for callers (e.g. 401 handling in wishlist). */
export type ApiRequestError = Error & { status?: number; details?: unknown; retryAfter?: number };

function wrapApiError(error: unknown): ApiRequestError {
  const message = getUserFriendlyErrorMessage(error);
  const err = new Error(message) as ApiRequestError;
  if (typeof error === "object" && error !== null && "status" in error) {
    const s = (error as { status: unknown }).status;
    if (typeof s === "number") err.status = s;
  }
  if (typeof error === "object" && error !== null && "details" in error) {
    err.details = (error as { details: unknown }).details;
  }
  if (typeof error === "object" && error !== null && "retryAfter" in error) {
    const ra = (error as { retryAfter: unknown }).retryAfter;
    if (typeof ra === "number") err.retryAfter = ra;
  }
  return err;
}

async function getAccessToken(): Promise<string | null> {
  const raw = await storage.get(KEYS.TOKENS);
  if (!raw) return null;
  try { return JSON.parse(raw)?.accessToken ?? null; } catch { return null; }
}

const AUTH_MUTATION_PATHS = /^\/auth\/(signup|login|shopify\/login|forgot-password)\/?$/;
const ACCOUNT_DELETE_PATH = /^\/api\/delete-account\/?$/;

function resolveRetryPolicy(path: string, method: string): { maxRetries: number } {
  const m = (method || "GET").toUpperCase();
  const isMutation = m !== "GET" && m !== "HEAD";
  if (isMutation) {
    if (AUTH_MUTATION_PATHS.test(path) || ACCOUNT_DELETE_PATH.test(path)) {
      return { maxRetries: 0 };
    }
    return { maxRetries: 0 };
  }
  return { maxRetries: 2 };
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method ?? "GET";
  const { maxRetries } = resolveRetryPolicy(path, method);

  return fetchWithRetry(async () => {
    const token = await getAccessToken();

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Accept": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const targetUrl = `${ENV.API_URL}${path}`;
    logger.debug(`[apiFetch] → ${targetUrl}`, method);

    const shouldUseTimeoutSignal = !init.signal && typeof AbortController !== "undefined";
    const controller = shouldUseTimeoutSignal ? new AbortController() : undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    if (controller) {
      timeoutId = setTimeout(() => controller.abort(), 20000);
    }

    try {
      const res = await fetch(targetUrl, {
        ...init,
        headers,
        signal: init.signal ?? controller?.signal,
      });

      const raw = await res.text();
      let data: unknown = null;
      if (raw && raw.length) {
        try { data = JSON.parse(raw); } catch { data = raw; }
      }

      if (!res.ok) {
        const retryAfterHeader = res.headers.get("Retry-After");
        const retryAfterParsed = retryAfterHeader ? parseInt(retryAfterHeader, 10) : NaN;
        const retryAfter = Number.isFinite(retryAfterParsed) ? retryAfterParsed : undefined;

        const error: {
          status: number;
          message: string;
          details: unknown;
          retryAfter?: number;
        } = {
          status: res.status,
          message: (data && typeof data === 'object' && 'error' in data && typeof (data as Record<string, unknown>).error === 'string')
            ? (data as Record<string, unknown>).error as string
            : (data && typeof data === 'object' && 'message' in data && typeof (data as Record<string, unknown>).message === 'string')
              ? (data as Record<string, unknown>).message as string
              : "Request failed",
          details: data,
        };
        if (retryAfter !== undefined) {
          error.retryAfter = retryAfter;
        }
        throw error;
      }

      return (data ?? {}) as T;
    } catch (error: any) {
      if (error?.name === "AbortError") {
        throw new Error("Request timed out");
      }
      throw error;
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }, {
    maxRetries,
    retryDelay: 1000,
    shouldRetry: (error) => isRetryableError(error),
  }).catch((error) => {
    throw wrapApiError(error);
  });
}
