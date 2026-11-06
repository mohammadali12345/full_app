import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { auth, optionalAuth } from '../middleware/auth';
import { sendPush } from '../lib/push';
import { validateBody } from '../middleware/validateBody';
import { deviceRegisterBody, deviceUnregisterBody } from '../validation/bodies';
import { devInfo, safeError } from '../lib/runtimeGuard';
import { GUEST_USER_EMAIL } from '../lib/appUsers';

const r = Router();

const isUniqueViolation = (e: unknown) =>
  typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P2002';

// Get or create a guest user for anonymous device registration
async function getOrCreateGuestUser() {
  const guestEmail = GUEST_USER_EMAIL;
  let guestUser = await prisma.user.findUnique({ where: { email: guestEmail } });

  if (!guestUser) {
    try {
      guestUser = await prisma.user.create({
        data: {
          email: guestEmail,
          name: 'Guest User',
          role: 'USER',
        },
      });
    } catch (e) {
      // Another request created it first.
      if (!isUniqueViolation(e)) throw e;
      guestUser = await prisma.user.findUnique({ where: { email: guestEmail } });
      if (!guestUser) throw e;
    }
  }

  return guestUser.id;
}

/** Links one Expo token to one owner. The token is unique, so a device never has two rows. */
async function assignToken(expoToken: string, userId: string, platform: string) {
  const write = () =>
    prisma.deviceToken.upsert({
      where: { expoToken },
      update: { userId, platform },
      create: { userId, expoToken, platform },
    });
  try {
    return await write();
  } catch (e) {
    // Two registrations of a brand-new token raced: the other one created the row, so update it.
    if (isUniqueViolation(e)) return write();
    throw e;
  }
}

// Register device - works for both authenticated and guest users.
// Every registered device is kept: guests share one placeholder user, and a customer can
// have several phones on the same platform. Dead tokens are removed only when Expo reports
// DeviceNotRegistered for them during a broadcast.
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

    // Signed in: the device belongs to that account (moves it away from the guest or a previous owner).
    // Signed out: the device belongs to the shared guest user.
    const userId = uid || await getOrCreateGuestUser();
    const token = await assignToken(expoToken.trim(), userId, platform);

    devInfo('[devices/register] ok', { platform, guest: !uid });
    res.json({ ...token, isGuest: !uid });
  } catch (_error) {
    safeError('[devices/register] failed', _error);
    res.status(500).json({ error: 'Failed to register device' });
  }
});

// Unregister device. The app calls this in two situations:
//  - Logout: the phone stays installed, so it is kept and moved to the guest user. It then gets
//    guest broadcasts and no longer counts as the customer's device.
//  - Turning notifications off (the app saves pushNotificationsEnabled=false first, signed in):
//    the row is deleted so this phone gets nothing, not even guest broadcasts.
r.post('/unregister', optionalAuth, validateBody(deviceUnregisterBody), async (req, res) => {
  // @ts-ignore
  const uid = req.userId as string | undefined;
  const { expoToken } = req.body as { expoToken: string };

  try {
    const existing = await prisma.deviceToken.findUnique({ where: { expoToken } });
    if (!existing) {
      devInfo('[devices/unregister] ok', { action: 'none' });
      return res.json({ ok: true });
    }

    const caller = uid
      ? await prisma.user.findUnique({ where: { id: uid }, select: { pushNotificationsEnabled: true } })
      : null;

    if (caller && caller.pushNotificationsEnabled === false) {
      await prisma.deviceToken.deleteMany({ where: { expoToken } });
      devInfo('[devices/unregister] ok', { action: 'deleted_opt_out' });
    } else {
      const guestId = await getOrCreateGuestUser();
      await assignToken(expoToken, guestId, existing.platform);
      devInfo('[devices/unregister] ok', { action: 'moved_to_guest' });
    }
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
