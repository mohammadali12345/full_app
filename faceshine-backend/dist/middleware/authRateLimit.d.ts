import type { Request, Response, NextFunction } from "express";
/** Login: 5 attempts / 15 minutes / IP (credential stuffing mitigation). */
export declare const rateLimitAuthLogin: (req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
/** Signup: 3 attempts / 15 minutes / IP. */
export declare const rateLimitAuthSignup: (req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
/** Shopify token login: 10 attempts / 15 minutes / IP. */
export declare const rateLimitAuthShopifyLogin: (req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
//# sourceMappingURL=authRateLimit.d.ts.map