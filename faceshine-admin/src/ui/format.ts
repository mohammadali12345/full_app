const nf = new Intl.NumberFormat("en-US");
const compactNf = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export const fmtNumber = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : nf.format(n));
export const fmtCompact = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n) ? "—" : Math.abs(n) < 10000 ? nf.format(n) : compactNf.format(n);

export function fmtMoney(n: number | null | undefined, currency = "USD", opts: { compact?: boolean } = {}) {
  if (n == null || !Number.isFinite(n)) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      notation: opts.compact && Math.abs(n) >= 10000 ? "compact" : "standard",
      maximumFractionDigits: opts.compact ? 1 : 2,
      minimumFractionDigits: opts.compact ? 0 : 2,
    }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}

export const fmtPercent = (n: number | null | undefined, digits = 1) =>
  n == null || !Number.isFinite(n) ? "—" : `${n.toFixed(digits)}%`;

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export const fmtDate = (iso: string | Date | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateFmt.format(d);
};
export const fmtDateTime = (iso: string | Date | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateTimeFmt.format(d);
};
/** For UTC day keys ("2026-11-17") from the backend series. */
export const fmtDayKey = (key: string) => shortDate.format(new Date(`${key}T00:00:00Z`));

export function fmtRelative(iso: string | Date | null | undefined, now = Date.now()) {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const s = Math.round((now - t) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return fmtDate(iso);
}

/** Change vs a previous period. Returns null when there is no meaningful baseline. */
export function pctChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export const platformLabel = (p: string) => (p === "ios" ? "iOS" : p === "android" ? "Android" : p);

export function initials(name: string | null | undefined, email?: string) {
  const src = (name || email || "?").trim();
  const parts = src.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

/** Shopify GID -> numeric id (for links into Shopify admin). */
/** "gid://shopify/Order/123" or a bare "123" (webhook ledger rows store Shopify's numeric id) → "123". */
export const shopifyNumericId = (gid: string | null | undefined) => {
  const m = /(?:^|\/)(\d+)$/.exec((gid ?? "").trim());
  return m ? m[1] : null;
};
