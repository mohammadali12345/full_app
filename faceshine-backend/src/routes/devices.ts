import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { auth, optionalAuth } from '../middleware/auth';
import { sendPush } from '../lib/push';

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
r.post('/register', optionalAuth, async (req, res) => {
  // @ts-ignore
  const uid = req.userId as string | undefined; // Optional - can be undefined for guests
  const { expoToken, platform } = req.body;

  if (!expoToken || !platform) {
    return res.status(400).json({ error: 'expoToken and platform required' });
  }

  try {
    // If user is logged in, use their userId
    // If not, use guest user ID
    const userId = uid || await getOrCreateGuestUser();

    const token = await prisma.deviceToken.upsert({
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
  } catch (error) {
    console.error('[devices/register] Error:', error);
    res.status(500).json({ error: 'Failed to register device' });
  }
});

// Unregister device - works without auth (anyone can unregister their device)
r.post('/unregister', async (req, res) => {
  const { expoToken } = req.body as { expoToken?: string };
  if (!expoToken) return res.status(400).json({ error: 'expoToken required' });

  try {
    await prisma.deviceToken.deleteMany({ where: { expoToken } });
    console.log(`[devices/unregister] Device unregistered: ${expoToken.substring(0, 20)}...`);
    res.json({ ok: true });
  } catch (error) {
    console.error('[devices/unregister] Error:', error);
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
