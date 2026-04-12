import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  Switch,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Alert,
} from "react-native";
import * as Notifications from "expo-notifications";
import { useAuth } from "@/hooks/useAuth";
import { updatePushNotificationsPreference, meUserToAuthUser } from "@/api/users";
import { enablePushRegistration, disablePushRegistration } from "@/hooks/usePushNotifications";

const TEXT = "#111827";
const MUTED = "#6B7280";
const BORDER = "rgba(17, 24, 39, 0.1)";
const CARD = "#FFFFFF";

const textBase = Platform.select({ android: { includeFontPadding: false } });

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: CARD,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
  },
  rowLeft: { flex: 1, paddingRight: 12 },
  title: { fontSize: 16, fontWeight: "600", color: TEXT, ...textBase },
  subtitle: { fontSize: 13, color: MUTED, marginTop: 4 },
});

type Props = {
  /** Extra style for the outer row */
  style?: object;
};

export function PushNotificationsToggle({ style }: Props) {
  const { user, applyAuthUser } = useAuth();
  const [busy, setBusy] = useState(false);

  const enabled = user?.pushNotificationsEnabled !== false;

  const applyServerUser = useCallback(
    async (next: boolean) => {
      const { user: me } = await updatePushNotificationsPreference(next);
      applyAuthUser(meUserToAuthUser(me));
    },
    [applyAuthUser]
  );

  const onToggle = async (next: boolean) => {
    if (!user || busy) return;
    setBusy(true);
    try {
      if (next) {
        const perm = await Notifications.getPermissionsAsync();
        let status = perm.status;
        if (status !== "granted") {
          const req = await Notifications.requestPermissionsAsync();
          status = req.status;
        }
        if (status !== "granted") {
          Alert.alert(
            "Permission needed",
            "Allow notifications in system settings to receive FaceShine updates on this device."
          );
          setBusy(false);
          return;
        }
        await applyServerUser(true);
        await enablePushRegistration();
      } else {
        await applyServerUser(false);
        await disablePushRegistration();
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      Alert.alert("Notifications", msg);
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <View style={[styles.row, style]}>
      <View style={styles.rowLeft}>
        <Text style={styles.title}>FaceShine push updates</Text>
        <Text style={styles.subtitle}>
          {enabled
            ? "Order news and offers from FaceShine (device must allow alerts)."
            : "Off — we will not send marketing pushes to this account."}
        </Text>
      </View>
      {busy ? (
        <ActivityIndicator color={TEXT} />
      ) : (
        <Switch
          accessibilityLabel="FaceShine push notifications"
          value={enabled}
          onValueChange={onToggle}
        />
      )}
    </View>
  );
}
