import { z } from "zod";
/** POST /auth/login */
export declare const authLoginBody: z.ZodObject<{
    email: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
    password: z.ZodString;
}, z.core.$strip>;
/** POST /auth/forgot-password */
export declare const authForgotPasswordBody: z.ZodObject<{
    email: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
}, z.core.$strip>;
/** POST /auth/signup */
export declare const authSignupBody: z.ZodObject<{
    email: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
    password: z.ZodString;
    name: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNull]>>;
}, z.core.$strip>;
/** POST /auth/shopify/login */
export declare const authShopifyLoginBody: z.ZodObject<{
    customerAccessToken: z.ZodString;
}, z.core.$strip>;
/** POST /devices/register — extra fields from clients are stripped by Zod default. */
export declare const deviceRegisterBody: z.ZodObject<{
    expoToken: z.ZodString;
    platform: z.ZodEnum<{
        ios: "ios";
        android: "android";
        web: "web";
    }>;
}, z.core.$strip>;
/** POST /devices/unregister */
export declare const deviceUnregisterBody: z.ZodObject<{
    expoToken: z.ZodString;
}, z.core.$strip>;
/** POST /orders/create */
export declare const orderCreateBody: z.ZodObject<{
    lineItems: z.ZodArray<z.ZodObject<{
        variantId: z.ZodString;
        quantity: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>;
    shippingAddress: z.ZodNullable<z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>>;
    billingAddress: z.ZodNullable<z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>>;
}, z.core.$strip>;
/** POST /wishlist/add, POST /users/wishlist */
export declare const wishlistUpsertBody: z.ZodObject<{
    productGid: z.ZodString;
    title: z.ZodOptional<z.ZodString>;
    imageUrl: z.ZodOptional<z.ZodString>;
    price: z.ZodPipe<z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>, z.ZodTransform<string | undefined, string | number | undefined>>;
}, z.core.$strip>;
/** POST /wishlist/remove */
export declare const wishlistRemoveBody: z.ZodObject<{
    productGid: z.ZodString;
}, z.core.$strip>;
/** POST /wishlist/sync */
export declare const wishlistSyncBody: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        productGid: z.ZodString;
        title: z.ZodOptional<z.ZodString>;
        imageUrl: z.ZodOptional<z.ZodString>;
        price: z.ZodPipe<z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>, z.ZodTransform<string | undefined, string | number | undefined>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
/** POST /loyalty/add */
export declare const loyaltyAddBody: z.ZodObject<{
    userId: z.ZodString;
    delta: z.ZodCoercedNumber<unknown>;
    reason: z.ZodString;
    meta: z.ZodOptional<z.ZodUnknown>;
}, z.core.$strip>;
/** POST /loyalty/redeem */
export declare const loyaltyRedeemBody: z.ZodObject<{
    amount: z.ZodCoercedNumber<unknown>;
}, z.core.$strip>;
/** POST /shopify/collections/:handle/filters */
export declare const collectionFiltersBody: z.ZodObject<{
    priceRange: z.ZodDefault<z.ZodTuple<[z.ZodCoercedNumber<unknown>, z.ZodCoercedNumber<unknown>], null>>;
    category: z.ZodOptional<z.ZodString>;
    tags: z.ZodPipe<z.ZodDefault<z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>>, z.ZodTransform<string[], (string | number)[]>>;
    rating: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
/** POST /shopify/checkout */
export declare const shopifyCheckoutBody: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        variantId: z.ZodString;
        quantity: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>;
    userEmail: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | null, string | null | undefined>>;
}, z.core.$strip>;
/** POST /admin/push/broadcast */
export declare const adminPushBroadcastBody: z.ZodObject<{
    title: z.ZodString;
    body: z.ZodString;
    data: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, z.core.$strip>;
/** POST /admin/app-users/giveaway/draw */
export declare const adminGiveawayDrawBody: z.ZodDiscriminatedUnion<[z.ZodObject<{
    selectionMode: z.ZodLiteral<"selected">;
    selectedUserIds: z.ZodArray<z.ZodString>;
    winnerCount: z.ZodCoercedNumber<unknown>;
}, z.core.$strip>, z.ZodObject<{
    selectionMode: z.ZodLiteral<"allEligible">;
    winnerCount: z.ZodCoercedNumber<unknown>;
}, z.core.$strip>], "selectionMode">;
//# sourceMappingURL=bodies.d.ts.map