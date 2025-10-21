"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const push_1 = require("../lib/push");
const r = (0, express_1.Router)();
r.post('/register', auth_1.auth, async (req, res) => {
    // @ts-ignore
    const uid = req.userId;
    const { expoToken, platform } = req.body;
    const token = await prisma_1.prisma.deviceToken.upsert({
        where: { expoToken },
        update: { userId: uid, platform },
        create: { userId: uid, expoToken, platform }
    });
    res.json(token);
});
r.post('/unregister', auth_1.auth, async (req, res) => {
    const { expoToken } = req.body;
    if (!expoToken)
        return res.status(400).json({ error: 'expoToken required' });
    await prisma_1.prisma.deviceToken.deleteMany({ where: { expoToken } });
    res.json({ ok: true });
});
r.post('/test', auth_1.auth, async (req, res) => {
    // @ts-ignore
    const uid = req.userId;
    const tokens = await prisma_1.prisma.deviceToken.findMany({ where: { userId: uid } });
    const result = await (0, push_1.sendPush)(tokens.map(t => t.expoToken), { title: 'Test', body: 'Hello from FaceShine!' });
    res.json(result);
});
exports.default = r;
//# sourceMappingURL=devices.js.map