import type { IconName } from "../ui/Icon";

export type AdminNavItem = {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  /** Extra search terms for the command palette. */
  keywords?: string;
};

export type AdminNavGroup = { label: string; items: AdminNavItem[] };

/** Navigation, grouped by job. Every route that existed before is still reachable. */
export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: "Overview",
    items: [
      { to: "/", label: "Dashboard", icon: "dashboard", end: true, keywords: "home kpi" },
      { to: "/analytics", label: "Analytics", icon: "analytics", keywords: "trends charts growth" },
    ],
  },
  {
    label: "Customers",
    items: [
      { to: "/app-users", label: "App users", icon: "users", keywords: "customers giveaway export" },
      { to: "/loyalty", label: "Loyalty", icon: "loyalty", keywords: "points rewards members ledger" },
      { to: "/users", label: "All accounts", icon: "accounts", keywords: "database delete admin" },
    ],
  },
  {
    label: "Commerce",
    items: [
      { to: "/app-sales", label: "App orders", icon: "orders", keywords: "sales revenue shopify" },
      { to: "/products", label: "Products", icon: "products", keywords: "catalog shopify inventory" },
      { to: "/collections", label: "Collections", icon: "collections", keywords: "categories catalog" },
      { to: "/wishlist", label: "Wishlists", icon: "heart", keywords: "favorites demand" },
    ],
  },
  {
    label: "Engagement",
    items: [{ to: "/push", label: "Push notifications", icon: "push", keywords: "broadcast campaign test send" }],
  },
  {
    label: "System",
    items: [{ to: "/settings", label: "System & settings", icon: "system", keywords: "health config environment" }],
  },
];

export const ADMIN_NAV: AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

/** Title for routes not in the nav (detail pages and legacy URLs). */
export function titleForPath(pathname: string): string {
  const exact = ADMIN_NAV.find((i) => i.to === pathname);
  if (exact) return exact.label;
  if (pathname.startsWith("/orders")) return "Point-earning orders";
  if (pathname.startsWith("/products/")) return "Product";
  const prefix = ADMIN_NAV.filter((i) => i.to !== "/").find((i) => pathname.startsWith(i.to));
  return prefix?.label ?? "FaceShine Admin";
}

export function groupForPath(pathname: string): string | null {
  for (const g of ADMIN_NAV_GROUPS) {
    if (g.items.some((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to) && i.to !== "/"))) return g.label;
  }
  if (pathname.startsWith("/orders")) return "Customers";
  return null;
}
