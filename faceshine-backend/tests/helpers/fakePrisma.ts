// Minimal in-memory stand-in for the Prisma calls used by the webhook, loyalty and account routes.
// Enforces the unique constraints that matter (User.email, LoyaltyPoint.idempotencyKey,
// LoyaltyOrder.shopifyOrderId) and serializes $transaction callbacks like the advisory lock does.
type Row = Record<string, any>;

let seq = 0;
const id = () => `id_${++seq}`;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([k, cond]) => {
    if (k === "NOT") return !matches(row, cond);
    if (k === "AND") return (cond as Row[]).every((c) => matches(row, c));
    if (k === "OR") return (cond as Row[]).some((c) => matches(row, c));
    const v = row[k];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      if ("equals" in cond) {
        return cond.mode === "insensitive"
          ? String(v ?? "").toLowerCase() === String(cond.equals).toLowerCase()
          : v === cond.equals;
      }
      if ("not" in cond) return v !== cond.not;
      if ("in" in cond) return (cond.in as unknown[]).includes(v);
      if ("gte" in cond) return v >= cond.gte;
      if ("lt" in cond) return v < cond.lt;
      if (k === "user") return matches(row.__user?.() ?? {}, cond);
      return false;
    }
    return v === cond;
  });
}

function uniqueError(field: string) {
  return Object.assign(new Error(`Unique constraint failed on ${field}`), { code: "P2002" });
}

export function createFakePrisma() {
  const db = {
    users: [] as Row[],
    points: [] as Row[],
    loyaltyOrders: [] as Row[],
    appOrders: [] as Row[],
    devices: [] as Row[],
    sessions: [] as Row[],
    wishlist: [] as Row[],
    pushNotifications: [] as Row[],
  };

  let chain: Promise<unknown> = Promise.resolve();

  const prisma: any = {
    __db: db,
    user: {
      findFirst: async ({ where }: any) => db.users.find((u) => matches(u, where)) ?? null,
      findMany: async ({ where, take }: any) => db.users.filter((u) => matches(u, where)).slice(0, take ?? undefined),
      findUnique: async ({ where }: any) => db.users.find((u) => matches(u, where)) ?? null,
      create: async ({ data }: any) => {
        if (db.users.some((u) => u.email === data.email)) throw uniqueError("email");
        const u = { id: id(), role: "USER", name: null, passwordHash: null, shopifyCustomer: null, pushNotificationsEnabled: true, createdAt: new Date(), ...data };
        db.users.push(u);
        return u;
      },
      update: async ({ where, data }: any) => {
        const u = db.users.find((x) => matches(x, where));
        if (!u) throw new Error("not found");
        Object.assign(u, data);
        return u;
      },
      delete: async ({ where }: any) => {
        const u = db.users.find((x) => matches(x, where));
        if (!u) throw new Error("not found");
        // onDelete: Cascade
        for (const key of ["points", "loyaltyOrders", "devices", "sessions", "wishlist"] as const) {
          db[key] = db[key].filter((r) => r.userId !== u.id);
        }
        db.users = db.users.filter((x) => x !== u);
        return u;
      },
    },
    appOrder: {
      upsert: async ({ where, create, update }: any) => {
        const ex = db.appOrders.find((o) => o.shopifyOrderId === where.shopifyOrderId);
        if (ex) return Object.assign(ex, update);
        const row = { id: id(), ...create };
        db.appOrders.push(row);
        return row;
      },
    },
    loyaltyOrder: {
      findUnique: async ({ where }: any) => db.loyaltyOrders.find((o) => o.shopifyOrderId === where.shopifyOrderId) ?? null,
      upsert: async ({ where, create, update }: any) => {
        const ex = db.loyaltyOrders.find((o) => o.shopifyOrderId === where.shopifyOrderId);
        if (ex) return Object.assign(ex, update);
        db.loyaltyOrders.push({ ...create });
        return create;
      },
    },
    loyaltyPoint: {
      create: async ({ data }: any) => {
        if (data.idempotencyKey && db.points.some((p) => p.idempotencyKey === data.idempotencyKey)) {
          throw uniqueError("idempotencyKey");
        }
        const row = { id: id(), createdAt: new Date(), idempotencyKey: null, meta: null, ...data };
        db.points.push(row);
        return row;
      },
      aggregate: async ({ where }: any) => ({
        _sum: { delta: db.points.filter((p) => matches(p, where)).reduce((s, p) => s + p.delta, 0) },
      }),
      findMany: async ({ where }: any) => db.points.filter((p) => matches(p, where)),
    },
    deviceToken: {
      upsert: async ({ where, create, update }: any) => {
        const ex = db.devices.find((d) => d.expoToken === where.expoToken);
        if (ex) return Object.assign(ex, update);
        const row = { id: id(), createdAt: new Date(), ...create };
        db.devices.push(row);
        return row;
      },
      deleteMany: async ({ where }: any) => {
        const before = db.devices.length;
        db.devices = db.devices.filter((d) => !matches(d, where));
        return { count: before - db.devices.length };
      },
      // `where.user` is matched against the owning user row (relation filter).
      findMany: async ({ where }: any) =>
        db.devices.filter((d) => matches({ ...d, __user: () => db.users.find((u) => u.id === d.userId) }, where)),
      findUnique: async ({ where }: any) => db.devices.find((d) => matches(d, where)) ?? null,
      count: async ({ where }: any = {}) =>
        db.devices.filter((d) => matches({ ...d, __user: () => db.users.find((u) => u.id === d.userId) }, where)).length,
    },
    pushNotification: {
      create: async ({ data }: any) => {
        const row = { id: id(), createdAt: new Date(), sentCount: 0, failedCount: 0, sentBy: null, data: null, ...data };
        db.pushNotifications.push(row);
        return row;
      },
      findMany: async ({ take }: any = {}) =>
        [...db.pushNotifications].sort((a, b) => b.createdAt - a.createdAt).slice(0, take ?? undefined),
      findUnique: async ({ where }: any) => db.pushNotifications.find((r) => r.id === where.id) ?? null,
      update: async ({ where, data }: any) => {
        const row = db.pushNotifications.find((r) => r.id === where.id);
        if (!row) throw new Error("not found");
        return Object.assign(row, data);
      },
    },
    wishlistItem: {
      findMany: async ({ where }: any) => db.wishlist.filter((w) => matches(w, where)),
    },
    session: {
      findUnique: async ({ where }: any) => db.sessions.find((s) => matches(s, where)) ?? null,
      deleteMany: async ({ where }: any) => {
        db.sessions = db.sessions.filter((s) => !matches(s, where));
        return { count: 0 };
      },
    },
    // Tagged-template raw calls used by lib/loyaltyOrders.ts.
    $executeRaw: async () => 1,
    $queryRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => {
      const orderId = String(values[0]);
      const byUser = new Map<string, number>();
      for (const p of db.points) {
        if (p.meta?.order_id != null && String(p.meta.order_id) === orderId) {
          byUser.set(p.userId, (byUser.get(p.userId) ?? 0) + p.delta);
        }
      }
      return [...byUser.entries()].sort((a, b) => b[1] - a[1]).map(([userId, total]) => ({ userId, total }));
    },
    $transaction: async (arg: any) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      // Serialize like pg_advisory_xact_lock; roll back writes when the callback throws.
      const run = chain.then(async () => {
        const snapshot = JSON.stringify(db.points);
        const states = JSON.stringify(db.loyaltyOrders);
        try {
          return await arg(prisma);
        } catch (e) {
          db.points = JSON.parse(snapshot, reviveDates);
          db.loyaltyOrders = JSON.parse(states, reviveDates);
          throw e;
        }
      });
      chain = run.catch(() => undefined);
      return run;
    },
  };
  return prisma;
}

function reviveDates(_k: string, v: unknown) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v) : v;
}
