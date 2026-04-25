import { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import * as WebBrowser from "expo-web-browser";
import { logger } from "@/utils/logger";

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

function normalizeProductId(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const v = raw.trim();
  if (!v) return undefined;
  if (v.startsWith("gid://shopify/Product/")) return v;
  const idMatch = v.match(/(\d{4,})$/);
  if (idMatch?.[1]) return `gid://shopify/Product/${idMatch[1]}`;
  return v;
}

function openProduct(
  router: ReturnType<typeof useRouter>,
  productId: string
) {
  const route = {
    pathname: "/(tabs)/product-details" as const,
    params: {
      id: productId,
      from: "notification",
      returnTo: "/(tabs)/index",
    },
  };
  console.log("[Push OTA debug] final route (router.push)", JSON.stringify(route));
  router.push(route);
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
  const rawProductId = pickString(
    data.productId,
    data.productGid,
    data.id,
    data.itemId
  );
  const productId = normalizeProductId(rawProductId);
  const collectionHandle = pickString(data.collectionHandle, data.categoryHandle, data.handle, data.category);
  const webUrl = pickString(data.url, data.actionUrl, data.webUrl, data.deepLink);
  logger.debug("[Push] Notification tap payload parsed", {
    title,
    hasMessage: Boolean(message),
    destination,
    productId,
    collectionHandle,
    webUrl,
    receivedAt,
  });

  if (
    productId &&
    (!destination || destination.includes("product") || destination.includes("item"))
  ) {
    console.log("[Push OTA debug] productId (raw from payload)", rawProductId ?? "(none)");
    console.log("[Push OTA debug] productId (normalized)", productId);
    logger.debug("[Push] Notification routing -> product", { productId });
    openProduct(router, productId);
    return;
  }

  if (
    collectionHandle &&
    (!destination || destination.includes("collection") || destination.includes("category"))
  ) {
    logger.debug("[Push] Notification routing -> collection", { collectionHandle });
    openCollection(router, collectionHandle);
    return;
  }

  if (isHttpUrl(webUrl)) {
    logger.debug("[Push] Notification routing -> web", { webUrl });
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
  logger.debug("[Push] Notification routing -> fallback", {
    ctaType,
    ctaValue,
  });
}

/** Handles notification taps (foreground/background) and cold-start open from a push. */
export function NotificationNavigationBridge() {
  const router = useRouter();
  const coldStartDone = useRef(false);

  useEffect(() => {
    logger.debug("[Push] Notification listeners attached");

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (coldStartDone.current || !response?.notification) return;
        coldStartDone.current = true;
        logger.debug("[Push] Cold-start notification response detected", {
          actionIdentifier: response.actionIdentifier,
          hasNotification: Boolean(response.notification),
        });
        void routeNotificationTap(router, response.notification);
      })
      .catch(() => {});

    const foregroundSub = Notifications.addNotificationReceivedListener((notification) => {
      const data = asRecord(notification.request.content.data);
      logger.debug("[Push] Foreground notification received", {
        title: pickString(notification.request.content.title),
        hasBody: Boolean(pickString(notification.request.content.body)),
        destination: pickString(data.destination, data.screen, data.route, data.target),
        productId: pickString(data.productId, data.productGid, data.id, data.itemId),
        collectionHandle: pickString(data.collectionHandle, data.categoryHandle, data.handle, data.category),
        webUrl: pickString(data.url, data.actionUrl, data.webUrl, data.deepLink),
      });
    });

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = asRecord(response.notification.request.content.data);
      logger.debug("[Push] Notification tap response received", {
        actionIdentifier: response.actionIdentifier,
        destination: pickString(data.destination, data.screen, data.route, data.target),
        productId: pickString(data.productId, data.productGid, data.id, data.itemId),
        collectionHandle: pickString(data.collectionHandle, data.categoryHandle, data.handle, data.category),
        webUrl: pickString(data.url, data.actionUrl, data.webUrl, data.deepLink),
      });
      void routeNotificationTap(router, response.notification);
    });

    return () => {
      foregroundSub.remove();
      sub.remove();
      logger.debug("[Push] Notification listeners removed");
    };
  }, [router]);

  return null;
}
