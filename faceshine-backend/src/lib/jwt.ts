    import jwt, { type JwtPayload, type Secret, type SignOptions } from "jsonwebtoken";

    const secret: Secret = process.env.JWT_SECRET as string;

    export interface TokenPayload extends JwtPayload {
    sub: string;
    jti: string;
    }

    // Accept wide input; we’ll assign it after literal creation to satisfy exactOptionalPropertyTypes
    type ExpiresInput = string | number;

    export const sign = (
    sub: string,
    jwtId: string,
    expires: ExpiresInput = "30d"
    ): string => {
    const payload = { sub, jti: jwtId } as const;

    // Create options without expiresIn first (avoids object-literal incompatibility)
    const options: SignOptions = { algorithm: "HS256" };

    // Now assign expiresIn with a relaxed cast. This sidesteps the template-literal StringValue typing.
    (options as any).expiresIn = expires;

    return jwt.sign(payload, secret, options);
    };

    export const verify = (token: string): TokenPayload => {
    return jwt.verify(token, secret, { algorithms: ["HS256"] }) as TokenPayload;
    };
