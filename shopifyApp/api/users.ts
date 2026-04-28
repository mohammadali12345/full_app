import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import type { AuthUser } from "@/types/auth";

export type MeUser = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  shopifyCustomer: string | null;
  pushNotificationsEnabled: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export function meUserToAuthUser(me: MeUser): AuthUser {
  return {
    id: me.id,
    email: me.email,
    name: me.name ?? undefined,
    role: me.role,
    shopifyCustomer: me.shopifyCustomer,
    shopifyCustomerId: me.shopifyCustomer ?? "",
    pushNotificationsEnabled: me.pushNotificationsEnabled,
  };
}

export async function getCurrentUser(): Promise<{ user: MeUser }> {
  return apiFetch<{ user: MeUser }>(endpoints.users.me, { method: "GET" });
}

export async function updatePushNotificationsPreference(
  pushNotificationsEnabled: boolean
): Promise<{ user: MeUser }> {
  return apiFetch<{ user: MeUser }>(endpoints.users.notifications, {
    method: "PATCH",
    body: JSON.stringify({ pushNotificationsEnabled }),
  });
}

export async function deleteAccount(): Promise<void> {
  await apiFetch<void>(endpoints.account.delete, {
    method: "DELETE",
  });
}
