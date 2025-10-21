export type PointsBalance = {
  customerId: string;
  balance: number;
  tier?: { name: string; minPoints: number } | null;
  updatedAt: string; // ISO
};

export type LedgerItem = {
  id: string;
  delta: number;
  reason: string;
  referenceId?: string | null;
  balanceAfter: number;
  createdAt: string; // ISO
};
