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

function tokenPreview(token: string): string {
  if (!token) return "<empty>";
  if (token.length <= 16) return token;
  return `${token.slice(0, 10)}...${token.slice(-6)}`;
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
    // The phone may still be registered as a guest from before sign-in. Remove it so an opted-out
    // customer gets no broadcasts at all (backend deletes the row because this account opted out).
    logger.debug("[Push] User opted out on server — removing this device's registration");
    try {
      await disablePushRegistration();
    } catch (err) {
      logger.debug("[Push] Opt-out unregister skipped", err);
    }
    return null;
  }
  return enablePushRegistration();
}

/**
 * Android 8+: notifications are posted to a channel; Android 13+ needs one before the permission prompt.
 * The backend sends to channelId "default" with high priority, so create it with high importance.
 * Safe to call repeatedly (an existing channel keeps the user's own settings).
 */
export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Face Shine",
      description: "Offers, new products and order updates",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#7C3AED",
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  } catch (err) {
    logger.debug("[Push] Android channel setup failed", err);
  }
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
      logger.debug("[Push] Skipping registration: simulator / non-device (real device required)");
      return null;
    }

    await ensureAndroidNotificationChannel();

    const deviceId = await getOrCreateDeviceId();
    logger.debug("[Push] Registration started", {
      platform: Platform.OS,
      appOwnership: Constants.appOwnership,
      deviceId,
      isDevice: Device.isDevice,
    });

    const perm = await Notifications.getPermissionsAsync();
    logger.debug("[Push] Existing permission status", {
      status: perm.status,
      granted: perm.granted,
      canAskAgain: perm.canAskAgain,
    });
    if (perm.status !== "granted") {
      logger.debug("[Push] Requesting push permission");
      const req = await Notifications.requestPermissionsAsync();
      logger.debug("[Push] Permission request result", {
        status: req.status,
        granted: req.granted,
        canAskAgain: req.canAskAgain,
      });
      if (req.status !== "granted") {
        logger.debug("[Push] Permission not granted — continuing without push");
        return null;
      }
    }

    const projectId = resolveExpoProjectId();
    logger.debug("[Push] Resolving Expo projectId", { projectId: projectId ?? "<missing>" });
    const token = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();
    logger.debug("[Push] Expo token generated", {
      tokenPreview: tokenPreview(token.data),
      isEmpty: !token.data?.trim(),
    });
    if (!token.data?.trim()) {
      logger.debug("[Push] Empty Expo token received; skipping backend registration");
      return null;
    }

    // Store expo token for unregistering later
    await storage.set("EXPO_TOKEN", token.data);

    logger.debug("[Push] Sending token to backend /devices/register", {
      deviceId,
      platform: Platform.OS,
      tokenPreview: tokenPreview(token.data),
    });
    await registerDevice({
      deviceId,
      expoToken: token.data,
      platform: Platform.OS === "ios" ? "ios" : "android",
    });
    logger.debug("[Push] Backend register success", {
      deviceId,
      tokenPreview: tokenPreview(token.data),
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
