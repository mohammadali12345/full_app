import * as Device from "expo-device";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { registerDevice, unregisterDevice } from "@/api/push";
import { ENV } from "@/config/env";
import { storage, KEYS } from "@/utils/storage";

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

export async function enablePushRegistration() {
  try {
    if (Constants.appOwnership === "expo") {
      console.log("[Push] Expo Go does not support push; use a development or production EAS build.");
      return null;
    }

    if (!Device.isDevice) {
      console.log("[Push] Skipping — simulator / non-device");
      return null;
    }

    const deviceId = await getOrCreateDeviceId();

    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      if (req.status !== "granted") {
        console.log("[Push] Permission not granted — continuing without push");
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
  } catch (error: any) {
    // Gracefully handle errors (e.g., Expo Go doesn't support push notifications)
    console.log('[Push] Push registration failed (this is OK in Expo Go):', error?.message || error);
    return null;
  }
}

export async function disablePushRegistration() {
  const deviceId = await getOrCreateDeviceId();
  await unregisterDevice(deviceId);
}
