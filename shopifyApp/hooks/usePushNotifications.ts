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
    // For development builds, this will work
    // For Expo Go, it will gracefully fail
    if (!Device.isDevice && __DEV__) {
      console.log('[Push] Skipping push registration - not a physical device or using Expo Go');
      console.log('[Push] To test push notifications, build a development build: npx expo run:ios or npx expo run:android');
      return null;
    }

    const deviceId = await getOrCreateDeviceId();

    // Request permissions
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      if (req.status !== "granted") {
        console.log('[Push] Push permission not granted - continuing without push notifications');
        return null;
      }
    }

    // Configure notification handler
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });

    // Get Expo push token
    // For development builds, this requires projectId
    const token = await Notifications.getExpoPushTokenAsync({
      projectId: process.env.EXPO_PUBLIC_EXPO_PROJECT_ID || undefined,
    });

    // Store expo token for unregistering later
    await storage.set("EXPO_TOKEN", token.data);

    // Register device with backend
    await registerDevice({
      deviceId,
      expoToken: token.data,
      platform: Platform.OS === "ios" ? "ios" : "android",
    });

    console.log('[Push] Successfully registered for push notifications:', token.data.substring(0, 20) + '...');
    return { deviceId, expoToken: token.data };
  } catch (error: any) {
    // Gracefully handle errors (e.g., Expo Go doesn't support push notifications)
    console.log('[Push] Push registration failed:', error?.message || error);
    console.log('[Push] This is normal in Expo Go. Build a development build to test push notifications.');
    return null;
  }
}

export async function disablePushRegistration() {
  const deviceId = await getOrCreateDeviceId();
  await unregisterDevice(deviceId);
}
