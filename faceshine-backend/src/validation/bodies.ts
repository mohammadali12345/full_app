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
    // The ledger column is an integer: a fractional delta used to fail inside the database (500).
    delta: z.coerce.number().finite().int(),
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
/** Optional Shopify discount code typed by the customer; Shopify decides whether it applies. */
const discountCodeField = z
    .string()
    .trim()
    .max(64)
    .nullish()
    .transform((v) => (v == null || v === "" ? null : v));

/** POST /shopify/cart/summary: Shopify-calculated prices, discounts and availability for the bag. */
export const shopifyCartSummaryBody = z.object({
    items: z.array(checkoutLineItem).min(1).max(100),
    discountCode: discountCodeField,
});

export const shopifyCheckoutBody = z.object({
    items: z.array(checkoutLineItem).min(1).max(100),
    discountCode: discountCodeField,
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
    /** Same key = same broadcast: a retry or double-click never sends twice. */
    idempotencyKey: z.string().trim().regex(/^[A-Za-z0-9_-]{8,100}$/).optional(),
    /** Explicitly send the same content again within 30 minutes. */
    allowRepeat: z.boolean().optional(),
});

/** POST /admin/push/test: check (dryRun) or send one test to a single customer's only device. */
const pushTestEmail = z.string().trim().toLowerCase().max(320).pipe(z.email());
export const adminPushTestBody = z.union([
    z.object({
        email: pushTestEmail,
        dryRun: z.literal(true),
    }),
    z.object({
        email: pushTestEmail,
        dryRun: z.literal(false).optional(),
        title: z.string().trim().min(1).max(200),
        body: z.string().trim().min(1).max(1000),
        /** The admin must state the device count they checked; only 1 is ever accepted. */
        expectedDevices: z.literal(1),
    }),
]);
export type AdminPushTestBody = z.infer<typeof adminPushTestBody>;

/** POST /admin/push/test/receipt */
export const adminPushReceiptBody = z.object({
    ticketId: z.string().trim().min(1).max(100),
});

/** POST /admin/app-users/giveaway/draw */
export const adminGiveawayDrawBody = z
    .object({
        winnerCount: z.coerce.number().int().min(1).max(500),
        // Omitted = all eligible app users (the original behaviour, kept for older admin builds).
        selectionMode: z.enum(["selected", "allEligible"]).optional(),
        selectedUserIds: z.array(z.string().trim().min(1).max(64)).max(20000).optional(),
    })
    .refine((b) => b.selectionMode !== "selected" || (b.selectedUserIds?.length ?? 0) > 0, {
        message: "selectedUserIds is required when selectionMode is 'selected'",
        path: ["selectedUserIds"],
    });
