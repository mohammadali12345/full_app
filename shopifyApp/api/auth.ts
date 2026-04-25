import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import { Session, Tokens, AuthUser } from "@/types/auth";
import { storage, KEYS, clearAuthSessionStorage } from "@/utils/storage";
import { meUserToAuthUser, type MeUser } from "@/api/users";
import { unregisterDevice } from "@/api/push";

async function writeJsonStorage(key: string, value: unknown): Promise<void> {
  if (value == null) {
    await storage.del(key);
    return;
  }
  const serialized = JSON.stringify(value);
  if (!serialized || serialized === "undefined") {
    await storage.del(key);
    return;
  }
  await storage.set(key, serialized);
}

async function parseJsonStorage<T>(key: string, raw: string | null): Promise<T | null> {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "undefined") {
    await storage.del(key);
    return null;
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    await storage.del(key);
    return null;
  }
}

export async function loginWithShopify(params: {
  email: string; password: string;
}) {
  // Backend will validate with Shopify Storefront, then return user + tokens
  const response = await apiFetch<{ token: string; user: any }>(endpoints.auth.login, {
    method: "POST",
    body: JSON.stringify(params),
  });

  // Transform backend response to match expected Session format
  const user = meUserToAuthUser(response.user as MeUser);
  const session: Session = {
    user,
    tokens: { accessToken: response.token },
  };

  await Promise.all([
    writeJsonStorage(KEYS.TOKENS, session.tokens),
    writeJsonStorage(KEYS.USER, user),
  ]);
  return session;
}

export async function signup(params: { email: string; password: string; name?: string | null }) {
  const response = await apiFetch<{ token: string; user: any }>(endpoints.auth.signup, {
    method: "POST",
    body: JSON.stringify(params),
  });

  // Transform backend response to match expected Session format
  const user = meUserToAuthUser(response.user as MeUser);
  const session: Session = {
    user,
    tokens: { accessToken: response.token },
  };

  await Promise.all([
    writeJsonStorage(KEYS.TOKENS, session.tokens),
    writeJsonStorage(KEYS.USER, user),
  ]);
  return session;
}

export async function refreshTokens() {
  const session = await apiFetch<{ tokens: Tokens }>(endpoints.auth.refresh, {
    method: "POST",
  });
  await writeJsonStorage(KEYS.TOKENS, session.tokens);
  return session.tokens;
}

export async function logout() {
  try {
    await unregisterDevice("");
  } catch {
    /* best-effort before session cleared */
  }
  try {
    await apiFetch<void>(endpoints.auth.logout, { method: "POST" });
  } catch {
    /* offline / expired token */
  }
  await clearAuthSessionStorage();
}

export async function getStoredSession(): Promise<{
  user: AuthUser | null; tokens: Tokens | null;
}> {
  const [u, t] = await Promise.all([storage.get(KEYS.USER), storage.get(KEYS.TOKENS)]);
  const [user, tokens] = await Promise.all([
    parseJsonStorage<AuthUser>(KEYS.USER, u),
    parseJsonStorage<Tokens>(KEYS.TOKENS, t),
  ]);
  return { user, tokens };
}
