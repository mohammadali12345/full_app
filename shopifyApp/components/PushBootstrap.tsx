import { useEffect, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { runPushRegistrationIfAllowed } from "@/hooks/usePushNotifications";
import { logger } from "@/utils/logger";

/**
 * After auth is hydrated, syncs server push preference and registers the device when allowed.
 * Guests (no session) still register for guest push, matching prior behavior.
 */
export function PushBootstrap() {
  const { loading, tokens, refreshUser } = useAuth();
  const refreshUserRef = useRef(refreshUser);
  refreshUserRef.current = refreshUser;

  useEffect(() => {
    if (loading) return;

    let cancelled = false;

    (async () => {
      try {
        let pushPref: boolean | null = null;
        const loggedIn = !!tokens?.accessToken;
        logger.debug("[PushBootstrap] flow_start", { loggedIn });

        if (loggedIn) {
          const u = await refreshUserRef.current();
          if (cancelled) return;
          pushPref = u?.pushNotificationsEnabled ?? true;
          logger.debug("[PushBootstrap] user_push_pref", { pushPref });
        }

        if (cancelled) return;

        const push = await runPushRegistrationIfAllowed({
          isLoggedIn: loggedIn,
          pushNotificationsEnabled: pushPref,
        });
        if (push) {
          logger.log("[PushBootstrap] Device registered", {
            deviceId: push.deviceId,
            tokenEmpty: !push.expoToken?.trim(),
          });
        } else {
          logger.debug("[PushBootstrap] Device registration skipped/not available");
        }
      } catch (e) {
        logger.error("[PushBootstrap] registration flow failed", e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loading, tokens?.accessToken]);

  return null;
}
