"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPush = sendPush;
async function sendPush(expoTokens, payload) {
    const messages = expoTokens.map(to => ({ to, sound: 'default', title: payload.title, body: payload.body, data: payload.data }));
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${process.env.EXPO_ACCESS_TOKEN}` },
        body: JSON.stringify(messages),
    });
    if (!res.ok)
        throw new Error(`Expo push failed ${res.status}`);
    return res.json();
}
//# sourceMappingURL=push.js.map