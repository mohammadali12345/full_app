import type { Prisma } from "@prisma/client";

export const DELETED_ACCOUNT_BLOCK_MARKER = "__DELETED_ACCOUNT_BLOCKED__";
export const GUEST_USER_EMAIL = "guest@faceshine.app";
export const FACE_SHINE_APP_SOURCE = "mobile_app";
export const CART_ATTR_SOURCE = "_faceshine_source";
export const CART_ATTR_APP_USER_EMAIL = "_app_user_email";

/**
 * "Not deleted in the app". NULL-safe: Prisma turns `NOT: { name: MARKER }` into SQL `NOT (name = $1)`,
 * which is never true when name IS NULL, so every account without a name was silently excluded
 * (from App Users, giveaways, exports and push broadcasts).
 */
export function notDeletedAccountWhere(): Prisma.UserWhereInput {
  return { OR: [{ name: null }, { NOT: { name: DELETED_ACCOUNT_BLOCK_MARKER } }] };
}

/** Eligible App Users: authenticated via FaceShine signup/login (not webhook-only website rows). */
export function appUserWhere(extra?: Prisma.UserWhereInput): Prisma.UserWhereInput {
  // AND keeps the caller's own OR (e.g. search) from replacing the deletion filter.
  return {
    AND: [
      {
        role: "USER",
        passwordHash: { not: null },
        email: { not: GUEST_USER_EMAIL },
      },
      notDeletedAccountWhere(),
      ...(extra ? [extra] : []),
    ],
  };
}

export function isEligibleAppUser(u: {
  role: string;
  passwordHash: string | null;
  email: string;
  name: string | null;
}): boolean {
  if (u.role !== "USER") return false;
  if (!u.passwordHash) return false;
  if (u.email === GUEST_USER_EMAIL) return false;
  if (u.name === DELETED_ACCOUNT_BLOCK_MARKER) return false;
  return true;
}

type OrderAttr = { name?: string; key?: string; value?: string };

export function getOrderNoteAttributes(order: {
  cart_attributes?: OrderAttr[];
  note_attributes?: OrderAttr[];
}): OrderAttr[] {
  const cart = order.cart_attributes ?? [];
  const note = order.note_attributes ?? [];
  return [...cart, ...note];
}

export function getAttributeValue(
  attributes: OrderAttr[],
  attrKey: string
): string | null {
  const found = attributes.find(
    (a) => a?.name === attrKey || a?.key === attrKey
  );
  const v = found?.value;
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export function isMobileAppOrder(order: {
  cart_attributes?: OrderAttr[];
  note_attributes?: OrderAttr[];
}): boolean {
  const attrs = getOrderNoteAttributes(order);
  return getAttributeValue(attrs, CART_ATTR_SOURCE) === FACE_SHINE_APP_SOURCE;
}
