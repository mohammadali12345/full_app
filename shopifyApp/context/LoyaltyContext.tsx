import React, { createContext, useContext, useEffect, useState } from "react";
import { PointsBalance, LedgerItem } from "@/types/loyalty";
import { getBalance, getLedger } from "@/api/loyalty";
import { useAuthContext } from "./AuthContext";

type Ctx = {
  balance: PointsBalance | null;
  ledger: LedgerItem[];
  refresh: () => Promise<void>;
  loading: boolean;
};

const LoyaltyContext = createContext<Ctx>({
  balance: null, ledger: [], refresh: async () => {}, loading: true,
});

export const LoyaltyProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { user } = useAuthContext();
  const [balance, setBalance] = useState<PointsBalance | null>(null);
  const [ledger, setLedger] = useState<LedgerItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) {
      setBalance(null);
      setLedger([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const b = await getBalance();
      const l = await getLedger();
      setBalance(b);
      setLedger(l.items);
    } catch {
      setBalance(null);
      setLedger([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [user?.id]);

  return (
    <LoyaltyContext.Provider value={{ balance, ledger, refresh: load, loading }}>
      {children}
    </LoyaltyContext.Provider>
  );
};

export const useLoyaltyContext = () => useContext(LoyaltyContext);
