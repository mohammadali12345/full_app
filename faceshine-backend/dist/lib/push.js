"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPush = sendPush;
const runtimeGuard_1 = require("./runtimeGuard");
async function sendPush(expoTokens, payload) {
    (0, runtimeGuard_1.opInfo)("[push] send_start", {
        tokenCount: expoTokens.length,
        title: payload.title,
        hasData: payload.data !== undefined,
    });
    const messages = expoTokens.map((to) => ({
        to,
        sound: "default",
        title: payload.title,
        body: payload.body,
        data: payload.data,
    }));
    const headers = {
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
    (0, runtimeGuard_1.opInfo)("[push] expo_http_response", { status: res.status, ok: res.ok });
    const text = await res.text();
    let json = null;
    try {
        json = text ? JSON.parse(text) : null;
    }
    catch {
        json = null;
    }
    if (!res.ok) {
        (0, runtimeGuard_1.safeError)("[push] expo_http_error", {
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
    (0, runtimeGuard_1.opInfo)("[push] expo_tickets", {
        ticketCount: tickets.length,
        okCount,
        errorCount,
    });
    return json ?? {};
}
//# sourceMappingURL=push.js.map