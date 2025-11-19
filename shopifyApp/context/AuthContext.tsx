import React, { createContext, useContext, useEffect, useState } from "react";
import { Session, AuthUser, Tokens } from "@/types/auth";
import { getStoredSession, logout as logoutApi, loginWithShopify } from "@/api/auth";
import { enablePushRegistration } from "@/hooks/usePushNotifications";
import { logger } from "@/utils/logger";

type Ctx = {
  user: AuthUser | null;
  tokens: Tokens | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  loading: boolean;
};

const AuthContext = createContext<Ctx>({
  user: null, tokens: null, login: async () => { }, logout: async () => { }, loading: true,
});

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const s = await getStoredSession();
      setUser(s.user); setTokens(s.tokens); setLoading(false);
    })();
  }, []);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const session = await loginWithShopify({ email, password });
      setUser(session.user); setTokens(session.tokens);

      // Re-register push notifications with user account (links device to user)
      try {
        await enablePushRegistration();
        logger.log('[Auth] Push notifications re-registered after login');
      } catch (error) {
        // Silently fail - push registration is optional
        logger.error('[Auth] Push notification re-registration failed:', error);
      }
    } catch (error) {
      // Re-throw the error so the login form can handle it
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
    <AuthContext.Provider value={{ user, tokens, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => useContext(AuthContext);
