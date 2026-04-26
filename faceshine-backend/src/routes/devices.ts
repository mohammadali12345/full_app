import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { auth, optionalAuth } from '../middleware/auth';
import { sendPush } from '../lib/push';
import { validateBody } from '../middleware/validateBody';
import { deviceRegisterBody, deviceUnregisterBody } from '../validation/bodies';
import { devInfo, safeError } from '../lib/runtimeGuard';

const r = Router();

// Get or create a guest user for anonymous device registration
async function getOrCreateGuestUser() {
  const guestEmail = 'guest@faceshine.app';
  let guestUser = await prisma.user.findUnique({ where: { email: guestEmail } });

  if (!guestUser) {
    guestUser = await prisma.user.create({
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
r.post('/register', optionalAuth, validateBody(deviceRegisterBody), async (req, res) => {
  // @ts-ignore
  const uid = req.userId as string | undefined; // Optional - can be undefined for guests
  const { expoToken, platform } = req.body as { expoToken: string; platform: string };

  try {
    devInfo('[devices/register] incoming', {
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
    const token = await prisma.deviceToken.upsert({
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
    await prisma.deviceToken.deleteMany({
      where: {
        userId,
        platform,
        expoToken: { not: normalizedToken },
      },
    });

    devInfo('[devices/register] ok', { platform, guest: !uid });
    res.json({ ...token, isGuest: !uid });
  } catch (_error) {
    safeError('[devices/register] failed', _error);
    res.status(500).json({ error: 'Failed to register device' });
  }
});

// Unregister device - works without auth (anyone can unregister their device)
r.post('/unregister', validateBody(deviceUnregisterBody), async (req, res) => {
  const { expoToken } = req.body as { expoToken: string };

  try {
    await prisma.deviceToken.deleteMany({ where: { expoToken } });
    devInfo('[devices/unregister] ok');
    res.json({ ok: true });
  } catch (_error) {
    safeError('[devices/unregister] failed', _error);
    res.status(500).json({ error: 'Failed to unregister device' });
  }
});

// Test notification - requires auth (for testing)
r.post('/test', auth, async (req, res) => {
  // @ts-ignore
  const uid = req.userId as string;
  const tokens = await prisma.deviceToken.findMany({ where: { userId: uid } });
  const result = await sendPush(tokens.map(t => t.expoToken), { title: 'Test', body: 'Hello from FaceShine!' });
  res.json(result);
});

export default r;
