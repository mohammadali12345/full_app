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
  const deviceId = await getOrCreateDeviceId();

  // permissions
  const perm = await Notifications.getPermissionsAsync();
  if (perm.status !== "granted") {
    const req = await Notifications.requestPermissionsAsync();
    if (req.status !== "granted") throw new Error("Push permission not granted");
  }

  // token
  const token = await Notifications.getExpoPushTokenAsync();
  await registerDevice({
    deviceId,
    expoToken: token.data,
    platform: Platform.OS === "ios" ? "ios" : "android",
  });

  return { deviceId, expoToken: token.data };
}

export async function disablePushRegistration() {
  const deviceId = await getOrCreateDeviceId();
  await unregisterDevice(deviceId);
}
