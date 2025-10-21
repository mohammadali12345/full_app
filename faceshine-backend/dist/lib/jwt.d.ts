import { type JwtPayload } from "jsonwebtoken";
export interface TokenPayload extends JwtPayload {
    sub: string;
    jti: string;
}
type ExpiresInput = string | number;
export declare const sign: (sub: string, jwtId: string, expires?: ExpiresInput) => string;
export declare const verify: (token: string) => TokenPayload;
export {};
//# sourceMappingURL=jwt.d.ts.map