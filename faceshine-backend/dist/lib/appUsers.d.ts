import type { Prisma } from "@prisma/client";
export declare const DELETED_ACCOUNT_BLOCK_MARKER = "__DELETED_ACCOUNT_BLOCKED__";
export declare const GUEST_USER_EMAIL = "guest@faceshine.app";
export declare const FACE_SHINE_APP_SOURCE = "mobile_app";
export declare const CART_ATTR_SOURCE = "_faceshine_source";
export declare const CART_ATTR_APP_USER_EMAIL = "_app_user_email";
/** Eligible App Users: authenticated via FaceShine signup/login (not webhook-only website rows). */
export declare function appUserWhere(extra?: Prisma.UserWhereInput): Prisma.UserWhereInput;
export declare function isEligibleAppUser(u: {
    role: string;
    passwordHash: string | null;
    email: string;
    name: string | null;
}): boolean;
type OrderAttr = {
    name?: string;
    key?: string;
    value?: string;
};
export declare function getOrderNoteAttributes(order: {
    cart_attributes?: OrderAttr[];
    note_attributes?: OrderAttr[];
}): OrderAttr[];
export declare function getAttributeValue(attributes: OrderAttr[], attrKey: string): string | null;
export declare function isMobileAppOrder(order: {
    cart_attributes?: OrderAttr[];
    note_attributes?: OrderAttr[];
}): boolean;
export {};
//# sourceMappingURL=appUsers.d.ts.map