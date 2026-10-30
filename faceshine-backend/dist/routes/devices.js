"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const push_1 = require("../lib/push");
const validateBody_1 = require("../middleware/validateBody");
const bodies_1 = require("../validation/bodies");
const runtimeGuard_1 = require("../lib/runtimeGuard");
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
r.post('/register', auth_1.optionalAuth, (0, validateBody_1.validateBody)(bodies_1.deviceRegisterBody), async (req, res) => {
    // @ts-ignore
    const uid = req.userId; // Optional - can be undefined for guests
    const { expoToken, platform } = req.body;
    try {
        (0, runtimeGuard_1.devInfo)('[devices/register] incoming', {
            platform,
            tokenEmpty: !expoToken?.trim(),
            tokenPrefix: expoToken?.slice(0, 10),
            tokenSuffix: expoToken?.slice(-6),
            hasAuthUser: Boolean(uid),
        });
        // If user is logged in, use their userId
        // If not, use guest user ID
        const userId = uid || await getOrCreateGuestUser();
        const normalizedToken = expoToken.trim();
        const token = await prisma_1.prisma.deviceToken.upsert({
            where: { expoToken },
            update: {
                userId, // Update userId if user logged in after registering as guest
                platform
            },
            create: {
                userId,
                expoToken: normalizedToken,
                platform
            }
        });
        // Keep only the latest token for this user/platform to avoid stale Expo Go/dev tokens
        // receiving pushes after users install a new TestFlight/production build.
        await prisma_1.prisma.deviceToken.deleteMany({
            where: {
                userId,
                platform,
                expoToken: { not: normalizedToken },
            },
        });
        (0, runtimeGuard_1.devInfo)('[devices/register] ok', { platform, guest: !uid });
        res.json({ ...token, isGuest: !uid });
    }
    catch (_error) {
        (0, runtimeGuard_1.safeError)('[devices/register] failed', _error);
        res.status(500).json({ error: 'Failed to register device' });
    }
});
// Unregister device - works without auth (anyone can unregister their device)
r.post('/unregister', (0, validateBody_1.validateBody)(bodies_1.deviceUnregisterBody), async (req, res) => {
    const { expoToken } = req.body;
    try {
        await prisma_1.prisma.deviceToken.deleteMany({ where: { expoToken } });
        (0, runtimeGuard_1.devInfo)('[devices/unregister] ok');
        res.json({ ok: true });
    }
    catch (_error) {
        (0, runtimeGuard_1.safeError)('[devices/unregister] failed', _error);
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