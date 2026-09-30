import api from "./client";

export type AppUserRow = {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  updatedAt: string;
  shopifyLinked: boolean;
  devicePlatforms: string[];
};

export type AppUsersListResponse = {
  total: number;
  page: number;
  limit: number;
  items: AppUserRow[];
};

export type GiveawayWinner = {
  userId?: string;
  name: string | null;
  email: string;
};

export type GiveawayDrawResult = {
  drawId: string;
  drawnAt: string;
  eligibleCount: number;
  winnerCount: number;
  winners: GiveawayWinner[];
};

export type GiveawayHistoryRow = {
  id: string;
  drawnAt: string;
  eligibleCount: number;
  winnerCount: number;
  winners: GiveawayWinner[];
};

export const getAppUsersSummary = () =>
  api.get<{ totalEligible: number }>("/admin/app-users/summary").then((r) => r.data);

export const listAppUsers = (params: { page?: number; limit?: number; q?: string }) =>
  api
    .get<AppUsersListResponse>("/admin/app-users", { params })
    .then((r) => r.data);

export type GiveawayDrawRequest =
  | {
      selectionMode: "selected";
      selectedUserIds: string[];
      winnerCount: number;
    }
  | {
      selectionMode: "allEligible";
      winnerCount: number;
    };

export const runGiveawayDraw = (payload: GiveawayDrawRequest) =>
  api
    .post<GiveawayDrawResult>("/admin/app-users/giveaway/draw", payload)
    .then((r) => r.data);

export const listGiveawayHistory = () =>
  api
    .get<GiveawayHistoryRow[]>("/admin/app-users/giveaway/history")
    .then((r) => r.data);

export async function downloadAppUsersCsv(q?: string) {
  const res = await api.get<string>("/admin/app-users/export.csv", {
    params: q ? { q } : undefined,
    responseType: "text",
  });
  const blob = new Blob([res.data], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "faceshine_app_users.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadGiveawayCsv(drawId: string) {
  const res = await api.get<string>(
    `/admin/app-users/giveaway/${drawId}/export.csv`,
    { responseType: "text" }
  );
  const blob = new Blob([res.data], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `giveaway_${drawId}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
