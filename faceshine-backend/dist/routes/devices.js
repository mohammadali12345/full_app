"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const push_1 = require("../lib/push");
const r = (0, express_1.Router)();
// Get or create a guest user for anonymous device registration
async function getOrCreateGuestUser() {
    const guestEmail = 'guest@faceshine.app';
    let guestUser = await prisma_1.prisma.user.findUnique({ where: { email: guestEmail } });
    if (!guestUser) {
        guestUser = await prisma_1.prisma.user.create({
            data: {
                email: guestEmail,
                name: 'Guest User',
                role: 'USER',
            },
        });
    }
    return guestUser.id;
}
// Register device - works for both authenticated and guest users
r.post('/register', auth_1.optionalAuth, async (req, res) => {
    // @ts-ignore
    const uid = req.userId; // Optional - can be undefined for guests
    const { expoToken, platform } = req.body;
    if (!expoToken || !platform) {
        return res.status(400).json({ error: 'expoToken and platform required' });
    }
    try {
        // If user is logged in, use their userId
        // If not, use guest user ID
        const userId = uid || await getOrCreateGuestUser();
        const token = await prisma_1.prisma.deviceToken.upsert({
            where: { expoToken },
            update: {
                userId, // Update userId if user logged in after registering as guest
                platform
            },
            create: {
                userId,
                expoToken,
                platform
            }
        });
        console.log(`[devices/register] Device registered: ${platform}, userId: ${userId}, guest: ${!uid}`);
        res.json({ ...token, isGuest: !uid });
    }
    catch (error) {
        console.error('[devices/register] Error:', error);
        res.status(500).json({ error: 'Failed to register device' });
    }
});
// Unregister device - works without auth (anyone can unregister their device)
r.post('/unregister', async (req, res) => {
    const { expoToken } = req.body;
    if (!expoToken)
        return res.status(400).json({ error: 'expoToken required' });
    try {
        await prisma_1.prisma.deviceToken.deleteMany({ where: { expoToken } });
        console.log(`[devices/unregister] Device unregistered: ${expoToken.substring(0, 20)}...`);
        res.json({ ok: true });
    }
    catch (error) {
        console.error('[devices/unregister] Error:', error);
        res.status(500).json({ error: 'Failed to unregister device' });
    }
});
// Test notification - requires auth (for testing)
r.post('/test', auth_1.auth, async (req, res) => {
    // @ts-ignore
    const uid = req.userId;
    const tokens = await prisma_1.prisma.deviceToken.findMany({ where: { userId: uid } });
    const result = await (0, push_1.sendPush)(tokens.map(t => t.expoToken), { title: 'Test', body: 'Hello from FaceShine!' });
    res.json(result);
});
exports.default = r;
//# sourceMappingURL=devices.js.map