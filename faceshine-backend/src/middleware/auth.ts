// src/middleware/auth.ts
import { verify } from '../lib/jwt';
import { prisma } from '../lib/prisma';
import { Request, Response, NextFunction } from 'express';

async function loadValidSession(jti: string, sub: string) {
    const session = await prisma.session.findUnique({ where: { jwtId: jti } });
    if (!session || session.userId !== sub) return null;
    if (session.expiresAt <= new Date()) {
        await prisma.session.deleteMany({ where: { jwtId: jti } }).catch(() => undefined);
        return null;
    }
    return session;
}

export async function auth(req: Request, res: Response, next: NextFunction) {
    const hdr = req.headers.authorization;
    if (!hdr?.startsWith('Bearer ')) return res.status(401).json({ error: 'Auth required' });

    try {
        const token = hdr.slice(7);
        const { sub, jti } = verify(token);
        const session = await loadValidSession(jti, sub);
        if (!session) return res.status(401).json({ error: 'Invalid session' });

        req.userId = sub;
        next();
    } catch {
        res.status(401).json({ error: 'Invalid token' });
    }
}

export async function optionalAuth(req: Request, res: Response, next: NextFunction) {
    const hdr = req.headers.authorization;

    if (!hdr?.startsWith('Bearer ')) {
        delete req.userId;
        return next();
    }

    try {
        const token = hdr.slice(7);
        const { sub, jti } = verify(token);
        const session = await loadValidSession(jti, sub);

        if (session) {
            req.userId = sub;
        } else {
            delete req.userId;
        }

        next();
    } catch {
        delete req.userId;
        next();
    }
}
