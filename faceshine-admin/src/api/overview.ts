import api from "./client";

export type OverviewRange = 7 | 30 | 90 | 365;

export type SeriesPoint = {
  date: string;
  signups: number;
  orders: number;
  revenue: number;
  pointsIssued: number;
  pointsRedeemed: number;
};

export type Overview = {
  generatedAt: string;
  range: { days: number; from: string; to: string; previousFrom: string };
  appUsers: { total: number; newInRange: number; newPrevRange: number; withDevice: number; shopifyLinked: number; optedOut: number };
  accounts: { total: number; admins: number; websiteOnly: number; deleted: number };
  devices: {
    total: number;
    byPlatform: Record<string, number>;
    guest: number;
    customer: number;
    reachable: number;
    reachableByPlatform: Record<string, number>;
    reachableGuest: number;
    optedOut: number;
    newInRange: number;
  };
  sales: {
    currency: string;
    orders: number;
    revenue: number;
    refundedOrVoided: number;
    customers: number;
    aov: number;
    previous: { orders: number; revenue: number; refundedOrVoided: number; customers: number; aov: number };
  };
  loyalty: { issuedInRange: number; redeemedInRange: number; issuedAllTime: number; redeemedAllTime: number; outstanding: number };
  push: {
    broadcastsInRange: number;
    acceptedInRange: number;
    failedInRange: number;
    acceptanceRate: number | null;
    last: { id: string; title: string; at: string; state: string; sent: number; total: number } | null;
  };
  series: SeriesPoint[];
  wishlistTop: Array<{ productGid: string; title: string | null; count: number }>;
  activity: Array<{ type: "signup" | "order" | "broadcast" | "giveaway"; at: string; title: string; detail: string }>;
  unavailable: Array<{ metric: string; reason: string }>;
};

export const getOverview = (days: OverviewRange) =>
  api.get<Overview>("/admin/overview", { params: { days } }).then((r) => r.data);
