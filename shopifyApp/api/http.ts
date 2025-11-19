// api/http.ts
import { ENV } from "@/config/env";
import { storage, KEYS } from "@/utils/storage";
import { fetchWithRetry, getUserFriendlyErrorMessage, isNetworkError } from "@/utils/network";
import { logger } from "@/utils/logger";

async function getAccessToken(): Promise<string | null> {
  const raw = await storage.get(KEYS.TOKENS);
  if (!raw) return null;
  try { return JSON.parse(raw)?.accessToken ?? null; } catch { return null; }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return fetchWithRetry(async () => {
    const token = await getAccessToken();

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Accept": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const targetUrl = `${ENV.API_URL}${path}`;
    logger.debug(`[apiFetch] → ${targetUrl}`, init?.method ?? "GET");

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

      const raw = await res.text(); // may be empty on 204 or OPTIONS
      let data: unknown = null;
      if (raw && raw.length) {
        try { data = JSON.parse(raw); } catch { data = raw; } // tolerate non-JSON
      }

      if (!res.ok) {
        const error = {
          status: res.status,
          message: (data && typeof data === 'object' && 'error' in data && typeof (data as Record<string, unknown>).error === 'string')
            ? (data as Record<string, unknown>).error as string
            : (data && typeof data === 'object' && 'message' in data && typeof (data as Record<string, unknown>).message === 'string')
              ? (data as Record<string, unknown>).message as string
              : "Request failed",
          details: data,
        };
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
    maxRetries: 3,
    retryDelay: 1000,
  }).catch((error) => {
    // Transform error to user-friendly message
    throw new Error(getUserFriendlyErrorMessage(error));
  });
}
