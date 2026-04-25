import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Session, AuthUser, Tokens } from "@/types/auth";
import { getStoredSession, logout as logoutApi, loginWithShopify } from "@/api/auth";
import { logger } from "@/utils/logger";
import { getCurrentUser, meUserToAuthUser } from "@/api/users";
import { storage, KEYS } from "@/utils/storage";

type Ctx = {
  user: AuthUser | null;
  tokens: Tokens | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  loading: boolean;
  /** Loads `/users/me` and updates local session (push preference, etc.). */
  refreshUser: () => Promise<AuthUser | null>;
  /** Persists user to memory + AsyncStorage without a round-trip. */
  applyAuthUser: (u: AuthUser) => void;
};

const AuthContext = createContext<Ctx>({
  user: null,
  tokens: null,
  login: async () => {},
  logout: async () => {},
  loading: true,
  refreshUser: async () => null,
  applyAuthUser: () => {},
});

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const [loading, setLoading] = useState(true);

  const applyAuthUser = useCallback((u: AuthUser) => {
    setUser(u);
    const serialized = JSON.stringify(u);
    if (!serialized || serialized === "undefined") {
      void storage.del(KEYS.USER);
      return;
    }
    void storage.set(KEYS.USER, serialized);
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    const raw = await storage.get(KEYS.TOKENS);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as { accessToken?: string };
      if (!parsed?.accessToken) return null;
    } catch {
      return null;
    }
    try {
      const { user: me } = await getCurrentUser();
      const authUser = meUserToAuthUser(me);
      applyAuthUser(authUser);
      return authUser;
    } catch (e) {
      logger.warn("[Auth] refreshUser failed", e);
      return null;
    }
  }, [applyAuthUser]);

  useEffect(() => {
    (async () => {
      const s = await getStoredSession();
      setUser(s.user);
      setTokens(s.tokens);
      setLoading(false);
    })();
  }, []);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const session = await loginWithShopify({ email, password });
      setUser(session.user);
      setTokens(session.tokens);
      // Push registration is handled by `PushBootstrap` using server preference.
    } catch (error) {
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await logoutApi();
      setUser(null); setTokens(null);
    } catch (error) {
      // Even if logout API fails, clear local state
      setUser(null); setTokens(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, tokens, login, logout, loading, refreshUser, applyAuthUser }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => useContext(AuthContext);
