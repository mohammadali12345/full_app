import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import { Session, AuthUser, Tokens } from "@/types/auth";
import { storage, KEYS, clearAuthSessionStorage } from "@/utils/storage";
import { meUserToAuthUser, type MeUser } from "@/api/users";
import { unregisterDevice } from "@/api/push";

export type AuthApiResponse = { token: string; user: MeUser };

export function buildSessionFromAuthResponse(response: AuthApiResponse): Session {
  const user = meUserToAuthUser(response.user);
  return {
    user,
    tokens: { accessToken: response.token },
  };
}

/** Persist token + user to device storage (does not update React state). */
export async function persistAuthSession(session: Session): Promise<Session> {
  await storage.set(KEYS.TOKENS, JSON.stringify(session.tokens));
  await storage.set(KEYS.USER, JSON.stringify(session.user));
  return session;
}

export async function loginWithShopify(params: {
  email: string; password: string;
}): Promise<Session> {
  const response = await apiFetch<AuthApiResponse>(endpoints.auth.login, {
    method: "POST",
    body: JSON.stringify({
      email: params.email.trim().toLowerCase(),
      password: params.password,
    }),
  });
  return buildSessionFromAuthResponse(response);
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(endpoints.auth.forgotPassword, {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export async function signup(params: {
  email: string;
  password: string;
  name?: string | null;
}): Promise<Session> {
  const response = await apiFetch<AuthApiResponse>(endpoints.auth.signup, {
    method: "POST",
    body: JSON.stringify({
      email: params.email.trim().toLowerCase(),
      password: params.password,
      name: params.name?.trim() || null,
    }),
  });
  return buildSessionFromAuthResponse(response);
}

export async function logout(): Promise<void> {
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
  user: AuthUser | null;
  tokens: Tokens | null;
}> {
  const [u, t] = await Promise.all([storage.get(KEYS.USER), storage.get(KEYS.TOKENS)]);
  return { user: u ? JSON.parse(u) : null, tokens: t ? JSON.parse(t) : null };
}
