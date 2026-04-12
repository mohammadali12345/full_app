import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import { DeviceRegistration } from "@/types/push";

export const registerDevice = (dto: DeviceRegistration) =>
  apiFetch<void>(endpoints.push.register, {
    method: "POST",
    body: JSON.stringify(dto),
  });

/** Removes device token on server; no-op if no stored Expo token (e.g. after clear or Expo Go). */
export const unregisterDevice = async (_deviceId: string) => {
  const { storage } = await import("@/utils/storage");
  const expoToken = await storage.get("EXPO_TOKEN");

  if (!expoToken) {
    return;
  }

  try {
    await apiFetch<void>(endpoints.push.unregister, {
      method: "POST",
      body: JSON.stringify({ expoToken }),
    });
  } catch {
    // Best-effort: still allow logout / toggle OFF to proceed
  }

  await storage.del("EXPO_TOKEN");
};

// Note: registerDevice works without authentication (guest registration supported)
// If user is logged in, device will be linked to their account
// If not, device will be registered as guest