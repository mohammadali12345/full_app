import * as Device from "expo-device";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { registerDevice, unregisterDevice } from "@/api/push";
import { ENV } from "@/config/env";
import { storage, KEYS } from "@/utils/storage";
import { logger } from "@/utils/logger";

function resolveExpoProjectId(): string | undefined {
  const fromExtra = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (fromExtra) return fromExtra;
  const fromEnv = ENV.EXPO_PROJECT_ID?.trim();
  return fromEnv || undefined;
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await storage.get(KEYS.DEVICE_ID);
  if (existing) return existing;
  const id = `${Platform.OS}-${Date.now()}`;
  await storage.set(KEYS.DEVICE_ID, id);
  return id;
}

/**
 * Registers with Expo + backend when allowed.
 * Logged-in users with server preference `false` skip registration (no device row / no pushes).
 * Guests (`isLoggedIn: false`) always attempt registration when OS allows.
 */
export async function runPushRegistrationIfAllowed(options: {
  isLoggedIn: boolean;
  pushNotificationsEnabled: boolean | null;
}): Promise<{ deviceId: string; expoToken: string } | null> {
  if (options.isLoggedIn && options.pushNotificationsEnabled === false) {
    logger.debug("[Push] User opted out on server — skipping device registration");
    return null;
  }
  return enablePushRegistration();
}

export async function enablePushRegistration() {
  try {
    if (Constants.appOwnership === "expo") {
      logger.debug(
        "[Push] Expo Go does not support push; use a dev or production EAS build."
      );
      return null;
    }

    if (!Device.isDevice) {
      logger.debug("[Push] Skipping — simulator / non-device");
      return null;
    }

    const deviceId = await getOrCreateDeviceId();

    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      if (req.status !== "granted") {
        logger.debug("[Push] Permission not granted — continuing without push");
        return null;
      }
    }

    const projectId = resolveExpoProjectId();
    const token = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    // Store expo token for unregistering later
    await storage.set("EXPO_TOKEN", token.data);

    await registerDevice({
      deviceId,
      expoToken: token.data,
      platform: Platform.OS === "ios" ? "ios" : "android",
    });

    return { deviceId, expoToken: token.data };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    const fcm =
      /FirebaseApp|FCM|fcm-credentials/i.test(msg) ||
      msg.includes("initializeApp");
    logger.debug(
      fcm
        ? "[Push] Android FCM not configured yet — follow https://docs.expo.dev/push-notifications/fcm-credentials/"
        : `[Push] Registration skipped: ${msg}`
    );
    return null;
  }
}

export async function disablePushRegistration() {
  const deviceId = await getOrCreateDeviceId();
  await unregisterDevice(deviceId);
}
