import { opInfo, safeError } from "./runtimeGuard";

/** Per request to Expo; two batches of 90 stay well inside the admin's 20 s wait. */
export const EXPO_REQUEST_TIMEOUT_MS = 8000;

/** Expo Push API ticket for one recipient */
export type ExpoPushTicket =
    | { status: "ok"; id: string }
    | { status: "error"; message: string; details?: { error?: string; [k: string]: unknown } };

export type ExpoPushResponse = {
    data?: ExpoPushTicket[];
    errors?: unknown;
};

export async function sendPush(
    expoTokens: string[],
    payload: { title: string; body: string; data?: unknown }
): Promise<ExpoPushResponse> {
    opInfo("[push] send_start", {
        tokenCount: expoTokens.length,
        title: payload.title,
        hasData: payload.data !== undefined,
    });
    const messages = expoTokens.map((to) => ({
        to,
        sound: "default" as const,
        // Android: deliver promptly (normal priority can be held back by Doze) on the app's
        // "default" channel. Devices without that channel fall back to Android's default channel.
        priority: "high" as const,
        channelId: "default",
        title: payload.title,
        body: payload.body,
        data: payload.data,
    }));

    const headers: Record<string, string> = {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
    };
    const token = process.env.EXPO_ACCESS_TOKEN?.trim();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    // Bounded wait: a hung request is reported as RequestTimedOut instead of holding the broadcast.
    // Expo may still have accepted it, so a timed-out batch is never retried automatically.
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers,
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(EXPO_REQUEST_TIMEOUT_MS),
    });
    opInfo("[push] expo_http_response", { status: res.status, ok: res.ok });

    const text = await res.text();
    let json: ExpoPushResponse | null = null;
    try {
        json = text ? (JSON.parse(text) as ExpoPushResponse) : null;
    } catch {
        json = null;
    }

    if (!res.ok) {
        safeError("[push] expo_http_error", {
            status: res.status,
            body: text?.slice(0, 500),
        });
        const hint = token
            ? "Check EXPO_ACCESS_TOKEN matches your Expo account (EAS → Access tokens)."
            : "Expo returned an error. If your project uses enhanced push security, set EXPO_ACCESS_TOKEN on the server.";
        throw new Error(`Expo push HTTP ${res.status}: ${text?.slice(0, 500) || res.statusText}. ${hint}`);
    }

    const tickets = Array.isArray(json?.data) ? json.data : [];
    const okCount = tickets.filter((t) => t.status === "ok").length;
    const errorCount = tickets.length - okCount;
    opInfo("[push] expo_tickets", {
        ticketCount: tickets.length,
        okCount,
        errorCount,
    });

    return json ?? {};
}

/** Expo push receipt for one ticket (available ~15 min after sending, kept for 24 h). */
export type ExpoPushReceipt =
    | { status: "ok" }
    | { status: "error"; message?: string; details?: { error?: string; [k: string]: unknown } };

/**
 * Looks up delivery receipts for ticket ids. A receipt "ok" means Apple/Google accepted the message
 * for delivery; it does not prove the notification was shown on the device. Ids without a receipt
 * yet are simply absent from the result.
 */
export async function getPushReceipts(ticketIds: string[]): Promise<Record<string, ExpoPushReceipt>> {
    const ids = [...new Set(ticketIds.filter((id) => typeof id === "string" && id.length > 0))];
    const out: Record<string, ExpoPushReceipt> = {};
    const headers: Record<string, string> = {
        Accept: "application/json",
        "Content-Type": "application/json",
    };
    const token = process.env.EXPO_ACCESS_TOKEN?.trim();
    if (token) headers.Authorization = `Bearer ${token}`;

    for (let i = 0; i < ids.length; i += 300) {
        const chunk = ids.slice(i, i + 300);
        const res = await fetch("https://exp.host/--/api/v2/push/getReceipts", {
            method: "POST",
            headers,
            body: JSON.stringify({ ids: chunk }),
            signal: AbortSignal.timeout(EXPO_REQUEST_TIMEOUT_MS),
        });
        const text = await res.text();
        if (!res.ok) {
            safeError("[push] receipts_http_error", { status: res.status, body: text?.slice(0, 300) });
            throw new Error(`Expo receipts HTTP ${res.status}`);
        }
        const json = text ? (JSON.parse(text) as { data?: Record<string, ExpoPushReceipt> }) : {};
        Object.assign(out, json.data ?? {});
    }
    opInfo("[push] receipts", {
        requested: ids.length,
        received: Object.keys(out).length,
        ok: Object.values(out).filter((r) => r.status === "ok").length,
    });
    return out;
}
