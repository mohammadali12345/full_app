// src/middleware/auth.ts
import { verify } from '../lib/jwt';
import { prisma } from '../lib/prisma';
import { Request, Response, NextFunction } from 'express';

export async function auth(req: Request, res: Response, next: NextFunction) {
    const hdr = req.headers.authorization;
    if (!hdr?.startsWith('Bearer ')) return res.status(401).json({ error: 'Auth required' });

    try {
        const token = hdr.slice(7);
        const { sub, jti } = verify(token);
        // Logout deletes this row; missing session rejects the JWT even before expiry.
        const session = await prisma.session.findUnique({ where: { jwtId: jti } });
        if (!session || session.userId !== sub) return res.status(401).json({ error: 'Invalid session' });

        req.userId = sub;  // definite string assigned
        next();
    } catch {
        res.status(401).json({ error: 'Invalid token' });
    }
}

// Optional auth - allows request to proceed even without token, but sets userId if token is valid
export async function optionalAuth(req: Request, res: Response, next: NextFunction) {
    const hdr = req.headers.authorization;

    // If no auth header, proceed without userId
    if (!hdr?.startsWith('Bearer ')) {
        delete req.userId;
        return next();
    }

    try {
        const token = hdr.slice(7);
        const { sub, jti } = verify(token);
        const session = await prisma.session.findUnique({ where: { jwtId: jti } });
        // No row after logout → do not attach userId (guest), even if JWT not expired yet.

        // If valid session, set userId; otherwise proceed without it
        if (session && session.userId === sub) {
            req.userId = sub;
        } else {
            delete req.userId;
        }

        next();
    } catch {
        // Invalid token, but proceed anyway (guest access)
        delete req.userId;
        next();
    }
}