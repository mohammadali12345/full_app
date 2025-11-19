import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { registerDevice, unregisterDevice } from "@/api/push";
import { storage, KEYS } from "@/utils/storage";

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await storage.get(KEYS.DEVICE_ID);
  if (existing) return existing;
  const id = `${Platform.OS}-${Date.now()}`;
  await storage.set(KEYS.DEVICE_ID, id);
  return id;
}

export async function enablePushRegistration() {
  try {
    // Check if we're in Expo Go (push notifications don't work in Expo Go SDK 53+)
    // This will gracefully fail if push notifications aren't available
    if (!Device.isDevice) {
      console.log('[Push] Skipping push registration - not a physical device or using Expo Go');
      return null;
    }

    const deviceId = await getOrCreateDeviceId();

    // permissions
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      if (req.status !== "granted") {
        console.log('[Push] Push permission not granted - continuing without push notifications');
        return null;
      }
    }

    // token
    const token = await Notifications.getExpoPushTokenAsync();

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
