import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import { DeviceRegistration } from "@/types/push";

export const registerDevice = (dto: DeviceRegistration) =>
  apiFetch<void>(endpoints.push.register, {
    method: "POST",
    body: JSON.stringify(dto),
  });

export const unregisterDevice = async (deviceId: string) => {
  // Get the expo token from storage to unregister
  // Note: Backend expects expoToken, not deviceId
  const { storage } = await import("@/utils/storage");
  const expoToken = await storage.get("EXPO_TOKEN"); // Using direct key since it's not in KEYS

  if (!expoToken) {
    throw new Error("No expo token found to unregister");
  }

  return apiFetch<void>(endpoints.push.unregister, {
    method: "POST",
    body: JSON.stringify({ expoToken }),
  });
};

// Note: registerDevice works without authentication (guest registration supported)
// If user is logged in, device will be linked to their account
// If not, device will be registered as guest