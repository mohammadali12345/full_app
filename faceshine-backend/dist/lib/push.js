"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPush = sendPush;
async function sendPush(expoTokens, payload) {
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
    const text = await res.text();
    let json = null;
    try {
        json = text ? JSON.parse(text) : null;
    }
    catch {
        json = null;
    }
    if (!res.ok) {
        const hint = token
            ? "Check EXPO_ACCESS_TOKEN matches your Expo account (EAS → Access tokens)."
            : "Expo returned an error. If your project uses enhanced push security, set EXPO_ACCESS_TOKEN on the server.";
        throw new Error(`Expo push HTTP ${res.status}: ${text?.slice(0, 500) || res.statusText}. ${hint}`);
    }
    return json ?? {};
}
//# sourceMappingURL=push.js.map