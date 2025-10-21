    // admin/api/users.ts
    export type Role = "ADMIN" | "USER";
    export type Status = "ACTIVE" | "SUSPENDED";

    export interface UserRow {
    id: string;
    name: string | null;
    email: string;
    role: Role;
    status: Status;
    createdAt: string;        // ISO
    lastLoginAt?: string|null;// ISO
    pointsTotal?: number;
    shopifyCustomer?: string | null;
    }

    export interface Paginated<T> {
    data: T[];
    pagination: { total: number; page: number; limit: number };
    }

    const asQuery = (params: Record<string, string | number | undefined>) =>
    new URLSearchParams(
        Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => [k, String(v)])
    ).toString();

    export async function listUsers(params: Record<string, string | number | undefined>): Promise<Paginated<UserRow>> {
    const res = await fetch(`/api/users?${asQuery(params)}`, { credentials: "include" });
    if (!res.ok) throw new Error("Failed to fetch users");
    return res.json();
    }

    export async function createUser(body: Partial<UserRow> & { password?: string }): Promise<UserRow> {
    const res = await fetch(`/api/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("Failed to create user");
    return res.json();
    }

    export async function updateUser(id: string, body: Partial<UserRow>): Promise<UserRow> {
    const res = await fetch(`/api/users/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("Failed to update user");
    return res.json();
    }

    export async function deleteUser(id: string): Promise<{ ok: boolean }> {
    const res = await fetch(`/api/users/${id}`, { method: "DELETE", credentials: "include" });
    if (!res.ok) throw new Error("Failed to delete user");
    return res.json();
    }

    export async function suspendUser(id: string): Promise<UserRow> {
    const res = await fetch(`/api/users/${id}/suspend`, { method: "POST", credentials: "include" });
    if (!res.ok) throw new Error("Failed to suspend user");
    return res.json();
    }

    export async function activateUser(id: string): Promise<UserRow> {
    const res = await fetch(`/api/users/${id}/activate`, { method: "POST", credentials: "include" });
    if (!res.ok) throw new Error("Failed to activate user");
    return res.json();
    }

    export async function adjustUserPoints(id: string, body: { delta: number; reason: string; meta?: unknown }) {
    const res = await fetch(`/api/users/${id}/points`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("Failed to adjust points");
    return res.json(); // { entry, pointsTotal }
    }

    export async function linkShopifyCustomer(id: string, shopifyCustomer: string): Promise<UserRow> {
    const res = await fetch(`/api/users/${id}/link-shopify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ shopifyCustomer }),
    });
    if (!res.ok) throw new Error("Failed to link Shopify customer");
    return res.json();
    }

    export async function sendPushToUser(params: { userId: string; title: string; body: string; data?: unknown }) {
    const res = await fetch(`/api/push/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ target: "user", ...params }),
    });
    if (!res.ok) throw new Error("Failed to send push");
    return res.json();
    }
