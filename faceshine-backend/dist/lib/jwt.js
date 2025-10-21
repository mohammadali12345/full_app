"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verify = exports.sign = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const secret = process.env.JWT_SECRET;
const sign = (sub, jwtId, expires = "30d") => {
    const payload = { sub, jti: jwtId };
    // Create options without expiresIn first (avoids object-literal incompatibility)
    const options = { algorithm: "HS256" };
    // Now assign expiresIn with a relaxed cast. This sidesteps the template-literal StringValue typing.
    options.expiresIn = expires;
    return jsonwebtoken_1.default.sign(payload, secret, options);
};
exports.sign = sign;
const verify = (token) => {
    return jsonwebtoken_1.default.verify(token, secret);
};
exports.verify = verify;
//# sourceMappingURL=jwt.js.map