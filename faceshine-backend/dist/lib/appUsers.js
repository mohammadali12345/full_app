"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CART_ATTR_APP_USER_EMAIL = exports.CART_ATTR_SOURCE = exports.FACE_SHINE_APP_SOURCE = exports.GUEST_USER_EMAIL = exports.DELETED_ACCOUNT_BLOCK_MARKER = void 0;
exports.appUserWhere = appUserWhere;
exports.isEligibleAppUser = isEligibleAppUser;
exports.getOrderNoteAttributes = getOrderNoteAttributes;
exports.getAttributeValue = getAttributeValue;
exports.isMobileAppOrder = isMobileAppOrder;
exports.DELETED_ACCOUNT_BLOCK_MARKER = "__DELETED_ACCOUNT_BLOCKED__";
exports.GUEST_USER_EMAIL = "guest@faceshine.app";
exports.FACE_SHINE_APP_SOURCE = "mobile_app";
exports.CART_ATTR_SOURCE = "_faceshine_source";
exports.CART_ATTR_APP_USER_EMAIL = "_app_user_email";
/** Eligible App Users: authenticated via FaceShine signup/login (not webhook-only website rows). */
function appUserWhere(extra) {
    return {
        role: "USER",
        passwordHash: { not: null },
        email: { not: exports.GUEST_USER_EMAIL },
        NOT: { name: exports.DELETED_ACCOUNT_BLOCK_MARKER },
        ...extra,
    };
}
function isEligibleAppUser(u) {
    if (u.role !== "USER")
        return false;
    if (!u.passwordHash)
        return false;
    if (u.email === exports.GUEST_USER_EMAIL)
        return false;
    if (u.name === exports.DELETED_ACCOUNT_BLOCK_MARKER)
        return false;
    return true;
}
function getOrderNoteAttributes(order) {
    const cart = order.cart_attributes ?? [];
    const note = order.note_attributes ?? [];
    return [...cart, ...note];
}
function getAttributeValue(attributes, attrKey) {
    const found = attributes.find((a) => a?.name === attrKey || a?.key === attrKey);
    const v = found?.value;
    return typeof v === "string" && v.trim() ? v.trim() : null;
}
function isMobileAppOrder(order) {
    const attrs = getOrderNoteAttributes(order);
    return getAttributeValue(attrs, exports.CART_ATTR_SOURCE) === exports.FACE_SHINE_APP_SOURCE;
}
//# sourceMappingURL=appUsers.js.map