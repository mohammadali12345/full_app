import { Request, Response, NextFunction } from "express";
import { verify } from "../lib/jwt";
import { prisma } from "../lib/prisma";

export async function optionalAuth(
    req: Request,
    _res: Response,
    next: NextFunction
) {
    const hdr = req.headers.authorization;
    if (!hdr?.startsWith("Bearer ")) {
        return next();
    }

    try {
        const token = hdr.slice(7);
        const { sub, jti } = verify(token);
        const session = await prisma.session.findUnique({
            where: { jwtId: jti },
        });
        if (!session || session.userId !== sub) {
            return next();
        }
        req.userId = sub;
    } catch {
        // Ignore invalid tokens for optional auth paths
    }
    return next();
}







