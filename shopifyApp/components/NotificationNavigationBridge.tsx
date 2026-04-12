import { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";

function openNotificationDetail(
  router: ReturnType<typeof useRouter>,
  notification: Notifications.Notification
) {
  const content = notification.request.content;
  const title = typeof content.title === "string" ? content.title : "";
  const body = typeof content.body === "string" ? content.body : "";
  const data = content.data;
  const rawDate = (notification as Notifications.Notification & { date?: number }).date;
  const receivedAt =
    typeof rawDate === "number" && !Number.isNaN(rawDate)
      ? new Date(rawDate).toISOString()
      : new Date().toISOString();
  const payload = JSON.stringify({ title, body, data, receivedAt });
  router.push({
    pathname: "/notification-detail",
    params: { payload },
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
        openNotificationDetail(router, response.notification);
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotificationDetail(router, response.notification);
    });

    return () => sub.remove();
  }, [router]);

  return null;
}
