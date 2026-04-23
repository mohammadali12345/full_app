import { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import * as WebBrowser from "expo-web-browser";

type RouterType = ReturnType<typeof useRouter>;

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string") {
      const t = value.trim();
      if (t) return t;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return undefined;
}

function isHttpUrl(v: string | undefined): v is string {
  return !!v && /^https?:\/\//i.test(v);
}

function openProduct(
  router: ReturnType<typeof useRouter>,
  productId: string
) {
  router.push({
    pathname: "/(tabs)/product-details",
    params: { id: productId, from: "notification", returnTo: "/(tabs)/index" },
  });
}

function openCollection(router: ReturnType<typeof useRouter>, handle: string) {
  router.push({
    pathname: "/collection/[handle]",
    params: { handle },
  });
}

function openFallbackNotification(
  router: RouterType,
  params: {
    title?: string;
    message?: string;
    imageUrl?: string;
    receivedAt?: string;
    ctaType?: "product" | "collection" | "web";
    ctaValue?: string;
    ctaLabel?: string;
  }
) {
  router.push({
    pathname: "/notification-detail",
    params: params as Record<string, string>,
  });
}

async function routeNotificationTap(router: RouterType, notification: Notifications.Notification) {
  const content = notification.request.content;
  const data = asRecord(content.data);
  const title = pickString(content.title);
  const message = pickString(content.body);
  const imageUrl = pickString(
    data.imageUrl,
    data.image,
    data.bannerImage,
    data.thumbnail,
    data.heroImage
  );

  const rawDate = (notification as Notifications.Notification & { date?: number }).date;
  const receivedAt =
    typeof rawDate === "number" && !Number.isNaN(rawDate)
      ? new Date(rawDate).toISOString()
      : undefined;

  const destination = pickString(data.destination, data.screen, data.route, data.target)?.toLowerCase();
  const productId = pickString(data.productId, data.productGid, data.id, data.itemId);
  const collectionHandle = pickString(data.collectionHandle, data.categoryHandle, data.handle, data.category);
  const webUrl = pickString(data.url, data.actionUrl, data.webUrl, data.deepLink);

  if (
    productId &&
    (!destination || destination.includes("product") || destination.includes("item"))
  ) {
    openProduct(router, productId);
    return;
  }

  if (
    collectionHandle &&
    (!destination || destination.includes("collection") || destination.includes("category"))
  ) {
    openCollection(router, collectionHandle);
    return;
  }

  if (isHttpUrl(webUrl)) {
    await WebBrowser.openBrowserAsync(webUrl);
    return;
  }

  const ctaType: "product" | "collection" | "web" | undefined = productId
    ? "product"
    : collectionHandle
      ? "collection"
      : isHttpUrl(webUrl)
        ? "web"
        : undefined;
  const ctaValue = ctaType === "product" ? productId : ctaType === "collection" ? collectionHandle : webUrl;
  const ctaLabel = ctaType === "product" ? "View product" : ctaType === "collection" ? "Shop collection" : ctaType === "web" ? "View offer" : undefined;

  openFallbackNotification(router, {
    title,
    message,
    imageUrl,
    receivedAt,
    ctaType,
    ctaValue,
    ctaLabel,
  });
}

/** Handles notification taps (foreground/background) and cold-start open from a push. */
export function NotificationNavigationBridge() {
  const router = useRouter();
  const coldStartDone = useRef(false);

  useEffect(() => {
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (coldStartDone.current || !response?.notification) return;
        coldStartDone.current = true;
        void routeNotificationTap(router, response.notification);
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      void routeNotificationTap(router, response.notification);
    });

    return () => sub.remove();
  }, [router]);

  return null;
}
