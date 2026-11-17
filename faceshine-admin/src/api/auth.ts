import api, { PROFILE_KEY, TOKEN_KEY } from "./client";

export type AdminProfile = { id: string; email: string; name: string | null; role: string };

export type LoginResponse = {
  token: string;
  user?: AdminProfile;
};

export async function login(email: string, password: string): Promise<LoginResponse> {
  return api.post<LoginResponse>("/auth/login", { email, password }).then((r) => r.data);
}

/** Ends the session on the server (revokes this token), then clears it locally. */
export async function logout(): Promise<void> {
  try {
    await api.post("/auth/logout", {}, { timeout: 5000 });
  } catch {
    /* the local session is cleared regardless */
  } finally {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem("role");
  }
}

export function storedProfile(): AdminProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as AdminProfile) : null;
  } catch {
    return null;
  }
}
