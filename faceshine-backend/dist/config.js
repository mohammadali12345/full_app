"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cfg = void 0;
exports.cfg = {
    jwt: process.env.JWT_SECRET,
    shop: {
        domain: process.env.SHOPIFY_STORE_DOMAIN,
        storefrontToken: process.env.SHOPIFY_STOREFRONT_TOKEN,
    },
};
//# sourceMappingURL=config.js.map