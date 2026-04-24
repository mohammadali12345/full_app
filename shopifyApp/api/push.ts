import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import { DeviceRegistration } from "@/types/push";
import { logger } from "@/utils/logger";

function tokenPreview(token: string): string {
  if (!token) return "<empty>";
  if (token.length <= 16) return token;
  return `${token.slice(0, 10)}...${token.slice(-6)}`;
}

export const registerDevice = (dto: DeviceRegistration) => {
  logger.debug("[PushAPI] POST /devices/register", {
    platform: dto.platform,
    deviceId: dto.deviceId,
    tokenPreview: tokenPreview(dto.expoToken),
    tokenEmpty: !dto.expoToken?.trim(),
  });
  return apiFetch<void>(endpoints.push.register, {
    method: "POST",
    body: JSON.stringify(dto),
  });
};

/** Removes device token on server; no-op if no stored Expo token (e.g. after clear or Expo Go). */
export const unregisterDevice = async (_deviceId: string) => {
  const { storage } = await import("@/utils/storage");
  const expoToken = await storage.get("EXPO_TOKEN");

  if (!expoToken) {
    logger.debug("[PushAPI] unregister skipped (no token in storage)");
    return;
  }

  try {
    logger.debug("[PushAPI] POST /devices/unregister", {
      tokenPreview: tokenPreview(expoToken),
    });
    await apiFetch<void>(endpoints.push.unregister, {
      method: "POST",
      body: JSON.stringify({ expoToken }),
    });
    logger.debug("[PushAPI] unregister success");
  } catch {
    // Best-effort: still allow logout / toggle OFF to proceed
    logger.warn("[PushAPI] unregister failed");
  }

  await storage.del("EXPO_TOKEN");
};

// Note: registerDevice works without authentication (guest registration supported)
// If user is logged in, device will be linked to their account
// If not, device will be registered as guest