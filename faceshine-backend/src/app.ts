import express from "express";
import cors from "cors";
import type { CorsOptions } from "cors";
import helmet from "helmet";

// Routers
import webhooks from "./routes/webhooks";
import authRoutes from "./routes/auth";
import loyaltyRoutes from "./routes/loyalty";
import deviceRoutes from "./routes/devices";
import adminRoutes from "./routes/admin";
import shopifyRoutes from "./routes/shopify";
import usersRoutes from "./routes/users";
import productsRoutes from "./routes/products";
import ordersRoutes from "./routes/orders";
import wishlistRoutes from "./routes/wishlist";
import { optionalAuth } from "./middleware/optionalAuth";
import { auth } from "./middleware/auth";
import { rateLimit } from "./middleware/rateLimit";
import { IS_PRODUCTION, devInfo, safeWarn } from "./lib/runtimeGuard";
import { prisma } from "./lib/prisma";
import { adminGraphQL } from "./lib/shopify";
import { hash } from "./lib/hash";
import { jsonErrorHandler } from "./middleware/errorHandler";
import { requestLog } from "./middleware/requestLog";

const app = express();
const DELETED_ACCOUNT_BLOCK_MARKER = "__DELETED_ACCOUNT_BLOCKED__";

/** Render (and similar) terminate TLS and forward one proxy hop — required for accurate req.ip rate limits. */
app.set("trust proxy", 1);

app.use(helmet());
app.use(requestLog);

/** Comma-separated list, e.g. https://admin.yoursite.com,http://localhost:5173 */
function buildCorsOrigin(): CorsOptions["origin"] {
  const raw = process.env.CORS_ORIGINS?.trim();

  if (!raw) {
    if (IS_PRODUCTION) {
      safeWarn("[cors] CORS_ORIGINS not set — browser Origins rejected (non-browser clients unchanged)");
      return (origin, cb) => {
        if (!origin) return cb(null, true);
        cb(new Error("Not allowed by CORS"));
      };
    }
    devInfo("[cors] CORS_ORIGINS not set — allowing all origins (development only)");
    return true;
  }

  const allowed = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return (origin, cb) => {
    if (!origin) return cb(null, true);
    if (allowed.includes(origin)) return cb(null, true);
    cb(new Error("Not allowed by CORS"));
  };
}

app.use(cors({ origin: buildCorsOrigin() }));

// IMPORTANT: raw body for Shopify webhooks MUST be before express.json()
app.use("/webhooks/shopify", express.raw({ type: "application/json" }));
app.use("/webhooks/shopify", webhooks);

// JSON parser for everything else
app.use(express.json());

// Health
app.get("/health", (_req, res) => {
    res.json({
        ok: true,
        service: "faceshine-backend",
        time: new Date().toISOString(),
    });
});

// Sensitive diagnostics — local/staging only; never mounted when NODE_ENV=production
const allowDebugRoutes =
    process.env.ENABLE_DEBUG_ROUTES === "1" &&
    process.env.NODE_ENV !== "production";

if (allowDebugRoutes) {
    console.warn("[app] ENABLE_DEBUG_ROUTES=1 — /debug/* routes are exposed (non-production only)");

    app.get("/debug/env", (_req, res) => {
        res.json({
            SHOPIFY_STORE_DOMAIN: process.env.SHOPIFY_STORE_DOMAIN ? "SET" : "MISSING",
            SHOPIFY_API_VERSION: process.env.SHOPIFY_API_VERSION || "NOT SET",
            SHOPIFY_ADMIN_TOKEN: process.env.SHOPIFY_ADMIN_TOKEN ? `SET (length: ${process.env.SHOPIFY_ADMIN_TOKEN.length})` : "MISSING",
            SHOPIFY_STOREFRONT_TOKEN: process.env.SHOPIFY_STOREFRONT_TOKEN ? `SET (length: ${process.env.SHOPIFY_STOREFRONT_TOKEN.length})` : "MISSING",
            DATABASE_URL: process.env.DATABASE_URL ? "SET" : "MISSING",
            JWT_SECRET: process.env.JWT_SECRET ? "SET" : "MISSING",
            NODE_ENV: process.env.NODE_ENV || "NOT SET",
        });
    });

    app.get("/debug/admin", async (_req, res) => {
        try {
            const { prisma } = await import("./lib/prisma");
            const adminUser = await prisma.user.findUnique({
                where: { email: "1@2" },
                select: {
                    id: true,
                    email: true,
                    name: true,
                    role: true,
                    passwordHash: true,
                    createdAt: true,
                },
            });

            res.json({
                found: !!adminUser,
                user: adminUser ? {
                    id: adminUser.id,
                    email: adminUser.email,
                    name: adminUser.name,
                    role: adminUser.role,
                    hasPasswordHash: !!adminUser.passwordHash,
                    passwordHashLength: adminUser.passwordHash?.length || 0,
                    createdAt: adminUser.createdAt,
                } : null,
            });
        } catch (error) {
            res.status(500).json({ error: String(error) });
        }
    });

    app.get("/debug/user", async (req, res) => {
        try {
            const email = req.query.email as string;
            if (!email) {
                return res.status(400).json({ error: "Email query parameter required" });
            }

            const { prisma } = await import("./lib/prisma");
            const user = await prisma.user.findUnique({
                where: { email: email.toLowerCase() },
                select: {
                    id: true,
                    email: true,
                    name: true,
                    shopifyCustomer: true,
                    role: true,
                    createdAt: true,
                },
            });

            if (!user) {
                return res.json({ found: false, message: "User not found" });
            }

            const orderPoints = await prisma.loyaltyPoint.findMany({
                where: {
                    userId: user.id,
                    reason: "order_paid",
                },
                orderBy: { createdAt: "desc" },
                take: 10,
            });

            res.json({
                found: true,
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    shopifyCustomer: user.shopifyCustomer,
                    role: user.role,
                    createdAt: user.createdAt,
                },
                orders: {
                    count: orderPoints.length,
                    orders: orderPoints.map(p => ({
                        id: (p.meta as any)?.order_id,
                        orderNumber: (p.meta as any)?.order_number,
                        totalPrice: (p.meta as any)?.total_price,
                        financialStatus: (p.meta as any)?.financial_status,
                        points: p.delta,
                        createdAt: p.createdAt,
                    })),
                },
            });
        } catch (error) {
            res.status(500).json({ error: String(error) });
        }
    });

    app.get("/debug/devices", async (_req, res) => {
        try {
            const { prisma } = await import("./lib/prisma");
            const devices = await prisma.deviceToken.findMany({
                select: {
                    id: true,
                    expoToken: true,
                    platform: true,
                    userId: true,
                    createdAt: true,
                },
                orderBy: { createdAt: "desc" },
                take: 20,
            });

            res.json({
                count: devices.length,
                devices: devices.map(d => ({
                    id: d.id,
                    expoToken: d.expoToken.substring(0, 30) + "...",
                    platform: d.platform,
                    userId: d.userId,
                    createdAt: d.createdAt,
                })),
            });
        } catch (error) {
            res.status(500).json({ error: String(error) });
        }
    });
}

// App routes
app.delete("/api/delete-account", auth, async (req, res) => {
  const userId = req.userId;
  if (!userId) return res.status(401).json({ error: "Auth required" });
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, shopifyCustomer: true },
  });
  if (!user) return res.status(404).json({ error: "User not found" });

  const shopifyCustomerId = user.shopifyCustomer;
  if (shopifyCustomerId) {
    const data = await adminGraphQL<{
      customer: {
        id: string;
        orders: { edges: Array<{ node: { id: string } }> };
      } | null;
    }>(
      `
        query DeleteAccountCustomerMeta($id: ID!) {
          customer(id: $id) {
            id
            orders(first: 1) {
              edges {
                node {
                  id
                }
              }
            }
          }
        }
      `,
      { id: shopifyCustomerId }
    );

    const hasOrders = Boolean(data.customer?.orders?.edges?.length);

    const deleteResp = await adminGraphQL<{
      customerDelete: {
        deletedCustomerId: string | null;
        userErrors: Array<{ message: string }>;
      };
    }>(
      `
        mutation DeleteAccountCustomer($id: ID!) {
          customerDelete(input: { id: $id }) {
            deletedCustomerId
            userErrors {
              message
            }
          }
        }
      `,
      { id: shopifyCustomerId }
    );

    const deleteFailed = Boolean(deleteResp.customerDelete.userErrors?.length);
    if (hasOrders && deleteFailed) {
      const anonEmail = `deleted+${user.id}@faceshine.invalid`;
      await adminGraphQL(
        `
          mutation DisableCustomerAfterDeleteRefusal($input: CustomerInput!) {
            customerUpdate(input: $input) {
              user {
                id
              }
              userErrors {
                message
              }
            }
          }
        `,
        {
          input: {
            id: shopifyCustomerId,
            email: anonEmail,
            firstName: "Deleted",
            lastName: "User",
            tags: ["faceshine_deleted"],
            note: "Deleted in FaceShine app (orders existed).",
          },
        }
      );
    }
  }

  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId: user.id } }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        name: DELETED_ACCOUNT_BLOCK_MARKER,
        passwordHash: await hash(`${user.id}-${Date.now()}-deleted`),
        shopifyCustomer: user.shopifyCustomer,
      },
    }),
  ]);

  return res.json({ ok: true });
});

app.use("/auth", authRoutes);
app.use("/loyalty", loyaltyRoutes);
app.use("/devices", deviceRoutes);
app.use("/admin", adminRoutes);
app.use("/shopify", optionalAuth, rateLimit, shopifyRoutes);
app.use("/users", usersRoutes);
app.use("/products", productsRoutes);
app.use("/orders", ordersRoutes);
app.use("/wishlist", wishlistRoutes);

app.use(jsonErrorHandler);

export default app;
