/**
 * Dashboard metrics, computed only from rows the backend actually stores. Pure (no DB access) so it
 * can be unit-tested. Anything that cannot be measured from stored data is listed in `unavailable`
 * instead of being estimated.
 */
import { DELETED_ACCOUNT_BLOCK_MARKER, GUEST_USER_EMAIL } from "./appUsers";

export type OverviewUser = {
    id: string;
    email: string;
    name: string | null;
    role: string;
    hasPassword: boolean;
    shopifyLinked: boolean;
    pushNotificationsEnabled: boolean;
    createdAt: Date;
};
export type OverviewDevice = { userId: string; platform: string; createdAt: Date };
export type OverviewPoint = { delta: number; reason: string; createdAt: Date };
export type OverviewOrder = {
    orderName: string | null;
    totalAmount: string;
    currency: string;
    financialStatus: string | null;
    customerEmail: string | null;
    customerName: string | null;
    at: Date;
};
export type OverviewPush = {
    id: string;
    title: string;
    createdAt: Date;
    sentCount: number;
    failedCount: number;
    totalCount: number;
    state: string;
};
export type OverviewGiveaway = { id: string; drawnAt: Date; winnerCount: number; eligibleCount: number };
export type OverviewWish = { productGid: string; title: string | null };

export type OverviewInput = {
    now: Date;
    days: number;
    users: OverviewUser[];
    devices: OverviewDevice[];
    /** Devices a broadcast would reach now (same selection as the broadcast itself). */
    reachable: OverviewDevice[];
    points: OverviewPoint[];
    orders: OverviewOrder[];
    pushes: OverviewPush[];
    giveaways: OverviewGiveaway[];
    wishlist: OverviewWish[];
};

export const OVERVIEW_RANGES = [7, 30, 90, 365] as const;
const DAY = 86_400_000;
const NOT_REVENUE = new Set(["refunded", "voided"]);

const round2 = (n: number) => Math.round(n * 100) / 100;
const amount = (s: string) => {
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
};
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export function isAppUser(u: OverviewUser): boolean {
    return u.role === "USER" && u.hasPassword && u.email !== GUEST_USER_EMAIL && u.name !== DELETED_ACCOUNT_BLOCK_MARKER;
}

export function computeOverview(input: OverviewInput) {
    const { now, days } = input;
    const to = now.getTime();
    const from = to - days * DAY;
    const prevFrom = from - days * DAY;
    const inRange = (d: Date) => d.getTime() > from && d.getTime() <= to;
    const inPrev = (d: Date) => d.getTime() > prevFrom && d.getTime() <= from;

    // ---- accounts
    const guest = input.users.find((u) => u.email === GUEST_USER_EMAIL);
    const appUsers = input.users.filter(isAppUser);
    const appUserIds = new Set(appUsers.map((u) => u.id));
    const usersWithDevice = new Set(input.devices.map((d) => d.userId));
    const optedOutIds = new Set(input.users.filter((u) => !u.pushNotificationsEnabled).map((u) => u.id));

    // ---- devices
    const byPlatform: Record<string, number> = {};
    for (const d of input.devices) byPlatform[d.platform] = (byPlatform[d.platform] ?? 0) + 1;

    // ---- sales (orders placed in the app, as recorded from Shopify webhooks)
    const currencyCount = new Map<string, number>();
    for (const o of input.orders) currencyCount.set(o.currency, (currencyCount.get(o.currency) ?? 0) + 1);
    const currency = [...currencyCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "USD";
    const salesOf = (pred: (d: Date) => boolean) => {
        const rows = input.orders.filter((o) => pred(o.at) && o.currency === currency);
        const counted = rows.filter((o) => !NOT_REVENUE.has((o.financialStatus ?? "").toLowerCase()));
        const revenue = counted.reduce((s, o) => s + amount(o.totalAmount), 0);
        return {
            orders: rows.length,
            revenue: round2(revenue),
            refundedOrVoided: rows.length - counted.length,
            customers: new Set(rows.map((o) => (o.customerEmail ?? "").toLowerCase()).filter(Boolean)).size,
            aov: counted.length ? round2(revenue / counted.length) : 0,
        };
    };
    const sales = salesOf(inRange);
    const salesPrev = salesOf(inPrev);

    // ---- loyalty
    const sumPts = (pred: (p: OverviewPoint) => boolean) => input.points.filter(pred).reduce((s, p) => s + p.delta, 0);
    const issuedInRange = sumPts((p) => p.delta > 0 && inRange(p.createdAt));
    const redeemedInRange = -sumPts((p) => p.delta < 0 && inRange(p.createdAt));

    // ---- push (broadcast history)
    const pushesInRange = input.pushes.filter((p) => inRange(p.createdAt));
    const accepted = pushesInRange.reduce((s, p) => s + p.sentCount, 0);
    const attempted = pushesInRange.reduce((s, p) => s + p.totalCount, 0);
    const lastPush = [...input.pushes].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

    // ---- daily series over the range (UTC days)
    const series: Array<{
        date: string;
        signups: number;
        orders: number;
        revenue: number;
        pointsIssued: number;
        pointsRedeemed: number;
    }> = [];
    const index = new Map<string, (typeof series)[number]>();
    for (let t = from + DAY; t <= to + 1; t += DAY) {
        const row = { date: dayKey(new Date(t)), signups: 0, orders: 0, revenue: 0, pointsIssued: 0, pointsRedeemed: 0 };
        if (!index.has(row.date)) {
            index.set(row.date, row);
            series.push(row);
        }
    }
    if (!index.has(dayKey(now))) {
        const row = { date: dayKey(now), signups: 0, orders: 0, revenue: 0, pointsIssued: 0, pointsRedeemed: 0 };
        index.set(row.date, row);
        series.push(row);
    }
    for (const u of appUsers) if (inRange(u.createdAt)) index.get(dayKey(u.createdAt))!.signups++;
    for (const o of input.orders) {
        if (!inRange(o.at) || o.currency !== currency) continue;
        const row = index.get(dayKey(o.at))!;
        row.orders++;
        if (!NOT_REVENUE.has((o.financialStatus ?? "").toLowerCase())) row.revenue = round2(row.revenue + amount(o.totalAmount));
    }
    for (const p of input.points) {
        if (!inRange(p.createdAt)) continue;
        const row = index.get(dayKey(p.createdAt))!;
        if (p.delta > 0) row.pointsIssued += p.delta;
        else row.pointsRedeemed += -p.delta;
    }

    // ---- wishlist demand
    const wish = new Map<string, { productGid: string; title: string | null; count: number }>();
    for (const w of input.wishlist) {
        const cur = wish.get(w.productGid) ?? { productGid: w.productGid, title: w.title, count: 0 };
        cur.count++;
        if (!cur.title && w.title) cur.title = w.title;
        wish.set(w.productGid, cur);
    }

    // ---- recent activity from stored records (there is no admin audit log)
    type Activity = { type: "signup" | "order" | "broadcast" | "giveaway"; at: string; title: string; detail: string };
    const activity: Activity[] = [
        ...appUsers.map((u) => ({
            type: "signup" as const,
            at: u.createdAt.toISOString(),
            title: u.name || u.email,
            detail: "Created an app account",
        })),
        ...input.orders.map((o) => ({
            type: "order" as const,
            at: o.at.toISOString(),
            title: `${o.orderName ?? "Order"} · ${amount(o.totalAmount).toFixed(2)} ${o.currency}`,
            detail: o.customerName || o.customerEmail || "App order",
        })),
        ...input.pushes.map((p) => ({
            type: "broadcast" as const,
            at: p.createdAt.toISOString(),
            title: p.title,
            detail: `Broadcast ${p.state} · ${p.sentCount}/${p.totalCount} accepted by Expo`,
        })),
        ...input.giveaways.map((g) => ({
            type: "giveaway" as const,
            at: g.drawnAt.toISOString(),
            title: `Giveaway draw · ${g.winnerCount} winner${g.winnerCount === 1 ? "" : "s"}`,
            detail: `${g.eligibleCount} participants`,
        })),
    ]
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .slice(0, 12);

    return {
        generatedAt: now.toISOString(),
        range: { days, from: new Date(from).toISOString(), to: now.toISOString(), previousFrom: new Date(prevFrom).toISOString() },
        appUsers: {
            total: appUsers.length,
            newInRange: appUsers.filter((u) => inRange(u.createdAt)).length,
            newPrevRange: appUsers.filter((u) => inPrev(u.createdAt)).length,
            withDevice: appUsers.filter((u) => usersWithDevice.has(u.id)).length,
            shopifyLinked: appUsers.filter((u) => u.shopifyLinked).length,
            optedOut: appUsers.filter((u) => optedOutIds.has(u.id)).length,
        },
        accounts: {
            total: input.users.length,
            admins: input.users.filter((u) => u.role === "ADMIN").length,
            websiteOnly: input.users.filter((u) => u.role === "USER" && !u.hasPassword && u.email !== GUEST_USER_EMAIL).length,
            deleted: input.users.filter((u) => u.name === DELETED_ACCOUNT_BLOCK_MARKER).length,
        },
        devices: {
            total: input.devices.length,
            byPlatform,
            guest: guest ? input.devices.filter((d) => d.userId === guest.id).length : 0,
            customer: input.devices.filter((d) => appUserIds.has(d.userId)).length,
            reachable: input.reachable.length,
            reachableByPlatform: input.reachable.reduce<Record<string, number>>((m, d) => ((m[d.platform] = (m[d.platform] ?? 0) + 1), m), {}),
            reachableGuest: guest ? input.reachable.filter((d) => d.userId === guest.id).length : 0,
            optedOut: input.devices.filter((d) => optedOutIds.has(d.userId)).length,
            newInRange: input.devices.filter((d) => inRange(d.createdAt)).length,
        },
        sales: { currency, ...sales, previous: salesPrev },
        loyalty: {
            issuedInRange,
            redeemedInRange,
            issuedAllTime: sumPts((p) => p.delta > 0),
            redeemedAllTime: -sumPts((p) => p.delta < 0),
            outstanding: sumPts(() => true),
        },
        push: {
            broadcastsInRange: pushesInRange.length,
            acceptedInRange: accepted,
            failedInRange: pushesInRange.reduce((s, p) => s + p.failedCount, 0),
            acceptanceRate: attempted ? round2((accepted / attempted) * 100) : null,
            last: lastPush
                ? {
                      id: lastPush.id,
                      title: lastPush.title,
                      at: lastPush.createdAt.toISOString(),
                      state: lastPush.state,
                      sent: lastPush.sentCount,
                      total: lastPush.totalCount,
                  }
                : null,
        },
        series,
        wishlistTop: [...wish.values()].sort((a, b) => b.count - a.count).slice(0, 5),
        activity,
        unavailable: [
            { metric: "Active users", reason: "The app does not report opens or last-seen times, so activity cannot be measured." },
            { metric: "Notification opens", reason: "Taps on notifications are not reported back to the backend." },
            { metric: "Admin audit log", reason: "Admin actions are not recorded, except broadcasts (sender) and giveaway draws." },
        ],
    };
}
