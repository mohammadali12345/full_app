import { opInfo, safeError } from "./runtimeGuard";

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

    const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers,
        body: JSON.stringify(messages),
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
