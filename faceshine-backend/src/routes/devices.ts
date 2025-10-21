import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { auth } from '../middleware/auth';
import { sendPush } from '../lib/push';

const r = Router();

r.post('/register', auth, async (req, res) => {
  // @ts-ignore
  const uid = req.userId as string;
  const { expoToken, platform } = req.body;
  const token = await prisma.deviceToken.upsert({
    where: { expoToken },
    update: { userId: uid, platform },
    create: { userId: uid, expoToken, platform }
  });
  res.json(token);
});

r.post('/unregister', auth, async (req, res) => {
  const { expoToken } = req.body as { expoToken?: string };
  if (!expoToken) return res.status(400).json({ error: 'expoToken required' });
  await prisma.deviceToken.deleteMany({ where: { expoToken } });
  res.json({ ok: true });
});

r.post('/test', auth, async (req, res) => {
  // @ts-ignore
  const uid = req.userId as string;
  const tokens = await prisma.deviceToken.findMany({ where: { userId: uid } });
  const result = await sendPush(tokens.map(t => t.expoToken), { title: 'Test', body: 'Hello from FaceShine!' });
  res.json(result);
});

export default r;
