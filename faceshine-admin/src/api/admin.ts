    import api from "./client";

    export type LoyaltyHistoryRow = {
    id: string;
    delta: number;
    reason: string;
    createdAt: string; // ISO date from backend
    };

    export type LoyaltyResponse = {
    balance: number;
    history: LoyaltyHistoryRow[];
};
        export type AdminUserRow = {
    id: string;
    email: string;
    name: string | null;       // adjust if your backend returns undefined
    createdAt: string;         // ISO string from backend
    };

    export const listUsers = () =>
    api.get<AdminUserRow[]>("/admin/users").then(r => r.data);

    export const getUserLoyalty = (userId: string) =>
    api.get<LoyaltyResponse>(`/admin/loyalty/${userId}`).then(r => r.data);
