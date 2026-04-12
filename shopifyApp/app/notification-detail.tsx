import React, { useMemo } from "react";
import { View, Text, ScrollView, StyleSheet, Platform } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HeaderBackButton } from "@/components/HeaderBackButton";
import { APP_SCREEN_BACKGROUND } from "@/constants/appTheme";

const TEXT = "#111827";
const MUTED = "#6B7280";
const BORDER = "rgba(17, 24, 39, 0.1)";

const textBase = Platform.select({ android: { includeFontPadding: false } });

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_SCREEN_BACKGROUND },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  title: { fontSize: 22, fontWeight: "800", color: TEXT, letterSpacing: -0.3, ...textBase },
  body: {
    fontSize: 16,
    lineHeight: 24,
    color: TEXT,
    marginBottom: 20,
    ...textBase,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: MUTED,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 8,
    marginTop: 16,
  },
  mono: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: 12,
    color: TEXT,
    backgroundColor: "rgba(17,24,39,0.05)",
    padding: 12,
    borderRadius: 12,
    overflow: "hidden",
  },
});

type Payload = {
  title?: string;
  body?: string;
  data?: unknown;
  receivedAt?: string;
};

function safeParsePayload(raw: string | undefined): Payload {
  if (!raw || typeof raw !== "string") {
    return {};
  }
  try {
    const v = JSON.parse(raw) as unknown;
    if (v && typeof v === "object") {
      return v as Payload;
    }
  } catch {
    /* ignore */
  }
  return { body: raw };
}

export default function NotificationDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { payload } = useLocalSearchParams<{ payload?: string }>();

  const parsed = useMemo(() => safeParsePayload(payload), [payload]);

  const dataText = useMemo(() => {
    try {
      return JSON.stringify(parsed.data ?? {}, null, 2);
    } catch {
      return String(parsed.data);
    }
  }, [parsed.data]);

  const headerTop = Math.max(insets.top + 8, 48);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: headerTop }]}>
        <HeaderBackButton
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace("/(tabs)");
          }}
          iconColor={TEXT}
          style={{ marginLeft: -8, marginBottom: 8 }}
        />
        <Text style={styles.title}>Notification</Text>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.label}>Title</Text>
        <Text style={styles.body}>{parsed.title?.trim() ? parsed.title : "—"}</Text>

        <Text style={styles.label}>Message</Text>
        <Text style={styles.body}>{parsed.body?.trim() ? parsed.body : "—"}</Text>

        <Text style={styles.label}>Received</Text>
        <Text style={styles.body}>
          {parsed.receivedAt
            ? (() => {
                try {
                  return new Date(parsed.receivedAt).toLocaleString();
                } catch {
                  return parsed.receivedAt;
                }
              })()
            : "—"}
        </Text>

        <Text style={styles.label}>Data</Text>
        <Text style={styles.mono} selectable>
          {dataText}
        </Text>
      </ScrollView>
    </View>
  );
}
