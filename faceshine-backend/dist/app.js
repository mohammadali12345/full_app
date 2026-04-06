"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
// Routers
const webhooks_1 = __importDefault(require("./routes/webhooks"));
const auth_1 = __importDefault(require("./routes/auth"));
const loyalty_1 = __importDefault(require("./routes/loyalty"));
const devices_1 = __importDefault(require("./routes/devices"));
const admin_1 = __importDefault(require("./routes/admin"));
const shopify_1 = __importDefault(require("./routes/shopify"));
const users_1 = __importDefault(require("./routes/users"));
const products_1 = __importDefault(require("./routes/products"));
const orders_1 = __importDefault(require("./routes/orders"));
const wishlist_1 = __importDefault(require("./routes/wishlist"));
const optionalAuth_1 = require("./middleware/optionalAuth");
const rateLimit_1 = require("./middleware/rateLimit");
const app = (0, express_1.default)();
app.use((0, helmet_1.default)());
/** Comma-separated list, e.g. https://admin.yoursite.com,http://localhost:5173 */
function buildCorsOrigin() {
    const raw = process.env.CORS_ORIGINS?.trim();
    const isProd = process.env.NODE_ENV === "production";
    if (!raw) {
        if (isProd) {
            console.warn("[cors] CORS_ORIGINS not set — browsers with an Origin header will be blocked. Set CORS_ORIGINS to your admin URL(s). Mobile apps (no Origin) still work.");
            return (origin, cb) => {
                if (!origin)
                    return cb(null, true);
                cb(new Error("Not allowed by CORS"));
            };
        }
        return true;
    }
    const allowed = raw.split(",").map((s) => s.trim()).filter(Boolean);
    return (origin, cb) => {
        if (!origin)
            return cb(null, true);
        if (allowed.includes(origin))
            return cb(null, true);
        cb(new Error("Not allowed by CORS"));
    };
}
app.use((0, cors_1.default)({ origin: buildCorsOrigin() }));
// IMPORTANT: raw body for Shopify webhooks MUST be before express.json()
app.use("/webhooks/shopify", express_1.default.raw({ type: "application/json" }));
app.use("/webhooks/shopify", webhooks_1.default);
// JSON parser for everything else
app.use(express_1.default.json());
// Health
app.get("/health", (_req, res) => {
    res.json({
        ok: true,
        service: "faceshine-backend",
        time: new Date().toISOString(),
    });
});
// Sensitive diagnostics — local/staging only; never mounted when NODE_ENV=production
const allowDebugRoutes = process.env.ENABLE_DEBUG_ROUTES === "1" &&
    process.env.NODE_ENV !== "production";
if (process.env.ENABLE_DEBUG_ROUTES === "1" && process.env.NODE_ENV === "production") {
    console.warn("[app] ENABLE_DEBUG_ROUTES is set but ignored in production — /debug/* disabled");
}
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
            const { prisma } = await Promise.resolve().then(() => __importStar(require("./lib/prisma")));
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
        }
        catch (error) {
            res.status(500).json({ error: String(error) });
        }
    });
    app.get("/debug/user", async (req, res) => {
        try {
            const email = req.query.email;
            if (!email) {
                return res.status(400).json({ error: "Email query parameter required" });
            }
            const { prisma } = await Promise.resolve().then(() => __importStar(require("./lib/prisma")));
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
                        id: p.meta?.order_id,
                        orderNumber: p.meta?.order_number,
                        totalPrice: p.meta?.total_price,
                        financialStatus: p.meta?.financial_status,
                        points: p.delta,
                        createdAt: p.createdAt,
                    })),
                },
            });
        }
        catch (error) {
            res.status(500).json({ error: String(error) });
        }
    });
    app.get("/debug/devices", async (_req, res) => {
        try {
            const { prisma } = await Promise.resolve().then(() => __importStar(require("./lib/prisma")));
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
        }
        catch (error) {
            res.status(500).json({ error: String(error) });
        }
    });
}
// App routes
app.use("/auth", auth_1.default);
app.use("/loyalty", loyalty_1.default);
app.use("/devices", devices_1.default);
app.use("/admin", admin_1.default);
app.use("/shopify", optionalAuth_1.optionalAuth, rateLimit_1.rateLimit, shopify_1.default);
app.use("/users", users_1.default);
app.use("/products", products_1.default);
app.use("/orders", orders_1.default);
app.use("/wishlist", wishlist_1.default);
exports.default = app;
//# sourceMappingURL=app.js.map