import type { Request, Response, NextFunction } from "express";
/** Login: 12 attempts / 15 min / normalized email + IP (after body validation). */
export declare const rateLimitAuthLogin: (req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
/** Signup: 10 attempts / 15 min / normalized email + IP (after body validation). */
export declare const rateLimitAuthSignup: (req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
/** Shopify token login: 10 / 15 min / IP (no email in body). */
export declare const rateLimitAuthShopifyLogin: (req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
/** Forgot password: 5 / 15 min / normalized email + IP (after body validation). */
export declare const rateLimitAuthForgotPassword: (req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
/**
 * Rate limit configuration (documented):
 * - Signup: 10 req / 15 min / SHA256(email)+IP
 * - Login: 12 req / 15 min / SHA256(email)+IP
 * - Forgot password: 5 req / 15 min / SHA256(email)+IP
 * - Shopify login: 10 req / 15 min / IP
 * - IP from req.ip with trust proxy enabled (Render)
 */
//# sourceMappingURL=authRateLimit.d.ts.map