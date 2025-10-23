// api/http.ts
import { ENV } from "@/config/env";
import { storage, KEYS } from "@/utils/storage";

async function getAccessToken(): Promise<string | null> {
  const raw = await storage.get(KEYS.TOKENS);
  if (!raw) return null;
  try { return JSON.parse(raw)?.accessToken ?? null; } catch { return null; }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${ENV.API_URL}${path}`, { ...init, headers });

  // ✅ Read body exactly once
  const raw = await res.text(); // may be empty on 204 or OPTIONS
  let data: any = null;
  if (raw && raw.length) {
    try { data = JSON.parse(raw); } catch { data = raw; } // tolerate non-JSON
  }

  if (!res.ok) {
    // Don't attempt a second read here
    throw {
      status: res.status,
      message: (data && data.error) || (data && data.message) || "Request failed",
      details: data,
    };
  }

  // For 204/empty, return {} so callers don't crash
  return (data ?? ({} as any)) as T;
}
