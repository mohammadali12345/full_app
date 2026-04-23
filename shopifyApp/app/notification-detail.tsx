import React, { useMemo, useState } from "react";
import { View, Text, ScrollView, StyleSheet, Platform, Image, TouchableOpacity, Alert } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HeaderBackButton } from "@/components/HeaderBackButton";
import { APP_SCREEN_BACKGROUND } from "@/constants/appTheme";
import * as WebBrowser from "expo-web-browser";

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
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: 190,
    backgroundColor: "rgba(17,24,39,0.05)",
  },
  bodyWrap: {
    padding: 16,
  },
  message: {
    fontSize: 16,
    lineHeight: 24,
    color: TEXT,
    ...textBase,
  },
  date: {
    marginTop: 10,
    fontSize: 13,
    color: MUTED,
    ...textBase,
  },
  ctaBtn: {
    marginTop: 16,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  ctaText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
    ...textBase,
  },
  fallbackMuted: {
    marginTop: 6,
    fontSize: 14,
    color: MUTED,
    ...textBase,
  },
});

function parseDateLabel(raw: string | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  try {
    return d.toLocaleString();
  } catch {
    return null;
  }
}

function cleanValue(v: string | string[] | undefined): string | undefined {
  const value = Array.isArray(v) ? v[0] : v;
  if (typeof value !== "string") return undefined;
  const t = value.trim();
  return t ? t : undefined;
}

function isHttpUrl(v: string | undefined): v is string {
  return !!v && /^https?:\/\//i.test(v);
}

export default function NotificationDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    title: rawTitle,
    message: rawMessage,
    imageUrl: rawImageUrl,
    receivedAt: rawReceivedAt,
    ctaType: rawCtaType,
    ctaValue: rawCtaValue,
    ctaLabel: rawCtaLabel,
  } = useLocalSearchParams<{
    title?: string;
    message?: string;
    imageUrl?: string;
    receivedAt?: string;
    ctaType?: string;
    ctaValue?: string;
    ctaLabel?: string;
  }>();
  const [openingCta, setOpeningCta] = useState(false);

  const title = cleanValue(rawTitle) ?? "Update from FaceShine";
  const message = cleanValue(rawMessage) ?? "Open the app to see the latest products and offers.";
  const imageUrl = cleanValue(rawImageUrl);
  const dateLabel = useMemo(() => parseDateLabel(cleanValue(rawReceivedAt)), [rawReceivedAt]);
  const ctaType = cleanValue(rawCtaType);
  const ctaValue = cleanValue(rawCtaValue);
  const ctaLabel = cleanValue(rawCtaLabel) ?? "Open";

  const headerTop = Math.max(insets.top + 8, 48);
  const canShowCta = !!ctaType && !!ctaValue;

  async function onCtaPress() {
    if (!ctaType || !ctaValue || openingCta) return;
    setOpeningCta(true);
    try {
      if (ctaType === "product") {
        router.push({
          pathname: "/(tabs)/product-details",
          params: { id: ctaValue, from: "notification", returnTo: "/(tabs)/index" },
        });
        return;
      }
      if (ctaType === "collection") {
        router.push({
          pathname: "/collection/[handle]",
          params: { handle: ctaValue },
        });
        return;
      }
      if (ctaType === "web" && isHttpUrl(ctaValue)) {
        await WebBrowser.openBrowserAsync(ctaValue);
      }
    } catch {
      Alert.alert("Unable to open", "Please try again.");
    } finally {
      setOpeningCta(false);
    }
  }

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
        <View style={styles.card}>
          {imageUrl ? <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" /> : null}
          <View style={styles.bodyWrap}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>
            {dateLabel ? <Text style={styles.date}>{dateLabel}</Text> : null}
            {canShowCta ? (
              <TouchableOpacity
                onPress={onCtaPress}
                disabled={openingCta}
                activeOpacity={0.86}
                style={styles.ctaBtn}
              >
                <Text style={styles.ctaText}>{openingCta ? "Opening..." : ctaLabel}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
        <Text style={styles.fallbackMuted}>
          We could not find a direct destination for this notification, so we opened this summary instead.
        </Text>
      </ScrollView>
    </View>
  );
}
