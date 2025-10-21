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
        const session = await prisma.session.findUnique({ where: { jwtId: jti } });
        if (!session || session.userId !== sub) return res.status(401).json({ error: 'Invalid session' });

        req.userId = sub;  // definite string assigned
        next();
    } catch {
        res.status(401).json({ error: 'Invalid token' });
    }
    }
