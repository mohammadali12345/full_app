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

/**
 * One CSV cell, quoted when needed. Customer-controlled text that starts like a spreadsheet formula
 * (=, +, -, @, tab, CR) gets a leading apostrophe so Excel/Sheets show it as text (CSV injection).
 * Same rule as the server exports (faceshine-backend/src/lib/csv.ts).
 */
export function escapeCsvCell(value: string): string {
  let v = value;
  if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = `'${v}`;
  if (/[",\n\r]/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

function triggerCsvDownload(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Full eligible pool export (server-generated). */
export async function downloadAppUsersCsv() {
  const res = await api.get<string>("/admin/app-users/export.csv", {
    responseType: "text",
  });
  triggerCsvDownload(res.data, "faceshine_app_users.csv");
}

/** Selected users only (client-generated from admin list row data). */
export function downloadSelectedAppUsersCsv(users: AppUserRow[]) {
  const header =
    "Name,Email,Created At,Updated At,Shopify Linked,Device Platforms\n";
  const uniqueById = new Map<string, AppUserRow>();
  for (const u of users) uniqueById.set(u.id, u);

  const lines = [...uniqueById.values()]
    .sort((a, b) => a.email.localeCompare(b.email))
    .map((u) => {
      const platforms = u.devicePlatforms.join("; ");
      return [
        escapeCsvCell(u.name ?? ""),
        escapeCsvCell(u.email),
        escapeCsvCell(u.createdAt),
        escapeCsvCell(u.updatedAt),
        u.shopifyLinked ? "yes" : "no",
        escapeCsvCell(platforms),
      ].join(",");
    });

  triggerCsvDownload(
    header + lines.join("\n"),
    "faceshine_app_users_selected.csv"
  );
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
