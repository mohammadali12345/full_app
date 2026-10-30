"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminGiveawayDrawBody = exports.adminPushBroadcastBody = exports.shopifyCheckoutBody = exports.collectionFiltersBody = exports.loyaltyRedeemBody = exports.loyaltyAddBody = exports.wishlistSyncBody = exports.wishlistRemoveBody = exports.wishlistUpsertBody = exports.orderCreateBody = exports.deviceUnregisterBody = exports.deviceRegisterBody = exports.authShopifyLoginBody = exports.authSignupBody = exports.authForgotPasswordBody = exports.authLoginBody = void 0;
const zod_1 = require("zod");
/** POST /auth/login */
exports.authLoginBody = zod_1.z.object({
    email: zod_1.z.string().trim().min(1).max(320).email().transform((e) => e.toLowerCase()),
    password: zod_1.z.string().min(1).max(256),
});
/** POST /auth/forgot-password */
exports.authForgotPasswordBody = zod_1.z.object({
    email: zod_1.z.string().trim().min(1).max(320).email().transform((e) => e.toLowerCase()),
});
const signupPassword = zod_1.z
    .string()
    .min(8)
    .max(256)
    .refine((pwd) => /[A-Z]/.test(pwd), { message: "Password must include an uppercase letter" })
    .refine((pwd) => /[a-z]/.test(pwd), { message: "Password must include a lowercase letter" })
    .refine((pwd) => /\d/.test(pwd), { message: "Password must include a number" });
/** POST /auth/signup */
exports.authSignupBody = zod_1.z.object({
    email: zod_1.z.string().trim().min(1).max(320).email().transform((e) => e.toLowerCase()),
    password: signupPassword,
    name: zod_1.z
        .union([zod_1.z.string().trim().min(2).max(200), zod_1.z.null()])
        .optional(),
});
/** POST /auth/shopify/login */
exports.authShopifyLoginBody = zod_1.z.object({
    customerAccessToken: zod_1.z.string().trim().min(1).max(4096),
});
/** POST /devices/register — extra fields from clients are stripped by Zod default. */
exports.deviceRegisterBody = zod_1.z.object({
    expoToken: zod_1.z.string().trim().min(1).max(512),
    platform: zod_1.z.enum(["ios", "android", "web"]),
});
/** POST /devices/unregister */
exports.deviceUnregisterBody = zod_1.z.object({
    expoToken: zod_1.z.string().trim().min(1).max(512),
});
const orderLineItem = zod_1.z.object({
    variantId: zod_1.z.string().trim().min(1).max(256),
    quantity: zod_1.z.coerce.number().int().positive().max(500),
});
/** POST /orders/create */
exports.orderCreateBody = zod_1.z.object({
    lineItems: zod_1.z.array(orderLineItem).min(1).max(100),
    shippingAddress: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional().nullable(),
    billingAddress: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional().nullable(),
});
const wishlistPrice = zod_1.z
    .union([zod_1.z.string().max(64), zod_1.z.number()])
    .optional()
    .transform((v) => (v === undefined ? undefined : String(v)));
/** POST /wishlist/add, POST /users/wishlist */
exports.wishlistUpsertBody = zod_1.z.object({
    productGid: zod_1.z.string().trim().min(1).max(2048),
    title: zod_1.z.string().max(2000).optional(),
    imageUrl: zod_1.z.string().max(2048).optional(),
    price: wishlistPrice,
});
/** POST /wishlist/remove */
exports.wishlistRemoveBody = zod_1.z.object({
    productGid: zod_1.z.string().trim().min(1).max(2048),
});
const wishlistSyncItem = zod_1.z.object({
    productGid: zod_1.z.string().trim().min(1).max(2048),
    title: zod_1.z.string().max(2000).optional(),
    imageUrl: zod_1.z.string().max(2048).optional(),
    price: wishlistPrice,
});
/** POST /wishlist/sync */
exports.wishlistSyncBody = zod_1.z.object({
    items: zod_1.z.array(wishlistSyncItem).max(500),
});
/** POST /loyalty/add */
exports.loyaltyAddBody = zod_1.z.object({
    userId: zod_1.z.string().trim().min(1).max(128),
    delta: zod_1.z.coerce.number().finite(),
    reason: zod_1.z.string().trim().min(1).max(200),
    meta: zod_1.z.unknown().optional(),
});
/** POST /loyalty/redeem */
exports.loyaltyRedeemBody = zod_1.z.object({
    amount: zod_1.z.coerce.number().finite().positive().max(1_000_000_000),
});
/** POST /shopify/collections/:handle/filters */
exports.collectionFiltersBody = zod_1.z.object({
    priceRange: zod_1.z.tuple([zod_1.z.coerce.number(), zod_1.z.coerce.number()]).default([0, 999_999]),
    category: zod_1.z.string().max(500).optional(),
    tags: zod_1.z
        .array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()]))
        .default([])
        .transform((a) => a.map((t) => String(t))),
    rating: zod_1.z.coerce.number().default(0),
});
const checkoutLineItem = zod_1.z.object({
    variantId: zod_1.z.string().trim().min(1).max(256),
    quantity: zod_1.z.coerce.number().int().positive().max(500),
});
/** POST /shopify/checkout */
exports.shopifyCheckoutBody = zod_1.z.object({
    items: zod_1.z.array(checkoutLineItem).min(1).max(100),
    userEmail: zod_1.z
        .string()
        .trim()
        .max(320)
        .nullish()
        .transform((v) => (v == null || v === "" ? null : v)),
});
/** POST /admin/push/broadcast */
exports.adminPushBroadcastBody = zod_1.z.object({
    title: zod_1.z.string().trim().min(1).max(200),
    body: zod_1.z.string().trim().min(1).max(4000),
    data: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
});
const giveawayWinnerCount = zod_1.z.coerce.number().int().min(1).max(500);
/** POST /admin/app-users/giveaway/draw */
exports.adminGiveawayDrawBody = zod_1.z.discriminatedUnion("selectionMode", [
    zod_1.z.object({
        selectionMode: zod_1.z.literal("selected"),
        selectedUserIds: zod_1.z
            .array(zod_1.z.string().trim().min(1).max(64))
            .min(1, "At least one participant must be selected")
            .max(5000),
        winnerCount: giveawayWinnerCount,
    }),
    zod_1.z.object({
        selectionMode: zod_1.z.literal("allEligible"),
        winnerCount: giveawayWinnerCount,
    }),
]);
//# sourceMappingURL=bodies.js.map