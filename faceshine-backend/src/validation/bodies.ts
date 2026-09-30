import { z } from "zod";

/** POST /auth/login */
export const authLoginBody = z.object({
    email: z.string().trim().min(1).max(320).email().transform((e) => e.toLowerCase()),
    password: z.string().min(1).max(256),
});

/** POST /auth/forgot-password */
export const authForgotPasswordBody = z.object({
    email: z.string().trim().min(1).max(320).email().transform((e) => e.toLowerCase()),
});

const signupPassword = z
    .string()
    .min(8)
    .max(256)
    .refine((pwd) => /[A-Z]/.test(pwd), { message: "Password must include an uppercase letter" })
    .refine((pwd) => /[a-z]/.test(pwd), { message: "Password must include a lowercase letter" })
    .refine((pwd) => /\d/.test(pwd), { message: "Password must include a number" });

/** POST /auth/signup */
export const authSignupBody = z.object({
    email: z.string().trim().min(1).max(320).email().transform((e) => e.toLowerCase()),
    password: signupPassword,
    name: z
        .union([z.string().trim().min(2).max(200), z.null()])
        .optional(),
});

/** POST /auth/shopify/login */
export const authShopifyLoginBody = z.object({
    customerAccessToken: z.string().trim().min(1).max(4096),
});

/** POST /devices/register — extra fields from clients are stripped by Zod default. */
export const deviceRegisterBody = z.object({
    expoToken: z.string().trim().min(1).max(512),
    platform: z.enum(["ios", "android", "web"]),
});

/** POST /devices/unregister */
export const deviceUnregisterBody = z.object({
    expoToken: z.string().trim().min(1).max(512),
});

const orderLineItem = z.object({
    variantId: z.string().trim().min(1).max(256),
    quantity: z.coerce.number().int().positive().max(500),
});

/** POST /orders/create */
export const orderCreateBody = z.object({
    lineItems: z.array(orderLineItem).min(1).max(100),
    shippingAddress: z.record(z.string(), z.unknown()).optional().nullable(),
    billingAddress: z.record(z.string(), z.unknown()).optional().nullable(),
});

const wishlistPrice = z
    .union([z.string().max(64), z.number()])
    .optional()
    .transform((v) => (v === undefined ? undefined : String(v)));

/** POST /wishlist/add, POST /users/wishlist */
export const wishlistUpsertBody = z.object({
    productGid: z.string().trim().min(1).max(2048),
    title: z.string().max(2000).optional(),
    imageUrl: z.string().max(2048).optional(),
    price: wishlistPrice,
});

/** POST /wishlist/remove */
export const wishlistRemoveBody = z.object({
    productGid: z.string().trim().min(1).max(2048),
});

const wishlistSyncItem = z.object({
    productGid: z.string().trim().min(1).max(2048),
    title: z.string().max(2000).optional(),
    imageUrl: z.string().max(2048).optional(),
    price: wishlistPrice,
});

/** POST /wishlist/sync */
export const wishlistSyncBody = z.object({
    items: z.array(wishlistSyncItem).max(500),
});

/** POST /loyalty/add */
export const loyaltyAddBody = z.object({
    userId: z.string().trim().min(1).max(128),
    delta: z.coerce.number().finite(),
    reason: z.string().trim().min(1).max(200),
    meta: z.unknown().optional(),
});

/** POST /loyalty/redeem */
export const loyaltyRedeemBody = z.object({
    amount: z.coerce.number().finite().positive().max(1_000_000_000),
});

/** POST /shopify/collections/:handle/filters */
export const collectionFiltersBody = z.object({
    priceRange: z.tuple([z.coerce.number(), z.coerce.number()]).default([0, 999_999]),
    category: z.string().max(500).optional(),
    tags: z
        .array(z.union([z.string(), z.number()]))
        .default([])
        .transform((a) => a.map((t) => String(t))),
    rating: z.coerce.number().default(0),
});

const checkoutLineItem = z.object({
    variantId: z.string().trim().min(1).max(256),
    quantity: z.coerce.number().int().positive().max(500),
});

/** POST /shopify/checkout */
export const shopifyCheckoutBody = z.object({
    items: z.array(checkoutLineItem).min(1).max(100),
    userEmail: z
        .string()
        .trim()
        .max(320)
        .nullish()
        .transform((v) => (v == null || v === "" ? null : v)),
});

/** POST /admin/push/broadcast */
export const adminPushBroadcastBody = z.object({
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(4000),
    data: z.record(z.string(), z.unknown()).optional(),
});

const giveawayWinnerCount = z.coerce.number().int().min(1).max(500);

/** POST /admin/app-users/giveaway/draw */
export const adminGiveawayDrawBody = z.discriminatedUnion("selectionMode", [
    z.object({
        selectionMode: z.literal("selected"),
        selectedUserIds: z
            .array(z.string().trim().min(1).max(64))
            .min(1, "At least one participant must be selected")
            .max(5000),
        winnerCount: giveawayWinnerCount,
    }),
    z.object({
        selectionMode: z.literal("allEligible"),
        winnerCount: giveawayWinnerCount,
    }),
]);
