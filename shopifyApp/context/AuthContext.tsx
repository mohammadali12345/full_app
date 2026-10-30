import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Session, AuthUser, Tokens } from "@/types/auth";
import {
  getStoredSession,
  logout as logoutApi,
  loginWithShopify,
  signup as signupApi,
  persistAuthSession,
} from "@/api/auth";
import { logger } from "@/utils/logger";
import { getCurrentUser, meUserToAuthUser } from "@/api/users";
import { storage, KEYS, clearAuthSessionStorage } from "@/utils/storage";
import type { ApiRequestError } from "@/api/http";

type Ctx = {
  user: AuthUser | null;
  tokens: Tokens | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (params: { email: string; password: string; name?: string | null }) => Promise<void>;
  logout: () => Promise<void>;
  loading: boolean;
  /** Loads `/users/me` and updates local session (push preference, etc.). */
  refreshUser: () => Promise<AuthUser | null>;
  /** Apply successful auth response to storage + in-memory state. */
  applySession: (session: Session) => Promise<void>;
  /** Persists user to memory + AsyncStorage without a round-trip. */
  applyAuthUser: (u: AuthUser) => void;
};

const AuthContext = createContext<Ctx>({
  user: null,
  tokens: null,
  login: async () => {},
  signup: async () => {},
  logout: async () => {},
  loading: true,
  refreshUser: async () => null,
  applySession: async () => {},
  applyAuthUser: () => {},
});

function isAuthFailureError(e: unknown): boolean {
  const status = (e as ApiRequestError)?.status;
  if (status === 401 || status === 403 || status === 404) return true;
  const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
  return (
    msg.includes("invalid session") ||
    msg.includes("invalid token") ||
    msg.includes("auth required") ||
    msg.includes("account deleted")
  );
}

function isNetworkLikeError(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
  return msg.includes("network") || msg.includes("fetch") || msg.includes("timeout");
}

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const [loading, setLoading] = useState(true);

  const applyAuthUser = useCallback((u: AuthUser) => {
    setUser(u);
    void storage.set(KEYS.USER, JSON.stringify(u));
  }, []);

  const applySession = useCallback(async (session: Session) => {
    await persistAuthSession(session);
    setUser(session.user);
    setTokens(session.tokens);
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    const stored = await getStoredSession();
    if (!stored.tokens?.accessToken) return null;
    try {
      const { user: me } = await getCurrentUser();
      const authUser = meUserToAuthUser(me);
      await applySession({ user: authUser, tokens: stored.tokens });
      return authUser;
    } catch (e) {
      if (isAuthFailureError(e)) {
        await clearAuthSessionStorage();
        setUser(null);
        setTokens(null);
        return null;
      }
      if (isNetworkLikeError(e)) {
        logger.warn("[Auth] refreshUser offline; keeping cached session", e);
        return stored.user;
      }
      logger.warn("[Auth] refreshUser failed", e);
      return stored.user;
    }
  }, [applySession]);

  useEffect(() => {
    (async () => {
      const s = await getStoredSession();
      if (!s.tokens?.accessToken) {
        setUser(null);
        setTokens(null);
        setLoading(false);
        return;
      }
      setUser(s.user);
      setTokens(s.tokens);
      setLoading(false);
      void refreshUser();
    })();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const session = await loginWithShopify({ email, password });
      await applySession(session);
    } finally {
      setLoading(false);
    }
  };

  const signup = async (params: { email: string; password: string; name?: string | null }) => {
    const session = await signupApi(params);
    await applySession(session);
  };

  const logout = async () => {
    setLoading(true);
    try {
      await logoutApi();
    } catch {
      await clearAuthSessionStorage();
    } finally {
      setUser(null);
      setTokens(null);
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        tokens,
        login,
        signup,
        logout,
        loading,
        refreshUser,
        applySession,
        applyAuthUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => useContext(AuthContext);
