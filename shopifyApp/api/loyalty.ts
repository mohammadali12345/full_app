import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import { PointsBalance, LedgerItem } from "@/types/loyalty";
import { Paginated } from "@/types/api";

export const getBalance = () =>
  apiFetch<PointsBalance>(endpoints.loyalty.balance);

export const getLedger = (cursor?: string) =>
  apiFetch<Paginated<LedgerItem>>(
    `${endpoints.loyalty.ledger}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`
  );
