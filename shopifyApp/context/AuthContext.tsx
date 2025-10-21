import React, { createContext, useContext, useEffect, useState } from "react";
import { Session, AuthUser, Tokens } from "@/types/auth";
import { getStoredSession, logout as logoutApi, loginWithShopify } from "@/api/auth";

type Ctx = {
  user: AuthUser | null;
  tokens: Tokens | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  loading: boolean;
};

const AuthContext = createContext<Ctx>({
  user: null, tokens: null, login: async () => {}, logout: async () => {}, loading: true,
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
    const session = await loginWithShopify({ email, password });
    setUser(session.user); setTokens(session.tokens);
    setLoading(false);
  };

  const logout = async () => {
    setLoading(true);
    await logoutApi();
    setUser(null); setTokens(null);
    setLoading(false);
  };

  return (
    <AuthContext.Provider value={{ user, tokens, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => useContext(AuthContext);
