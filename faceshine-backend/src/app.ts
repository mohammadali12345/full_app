import express from "express";
import cors from "cors";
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
import { auth } from "./middleware/auth";
import { optionalAuth } from "./middleware/optionalAuth";
import { rateLimit } from "./middleware/rateLimit";

const app = express();

app.use(helmet());
app.use(cors({ origin: "*" }));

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

// Diagnostic endpoint to check environment variables (for debugging)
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

// App routes
app.use("/auth", authRoutes);
app.use("/loyalty", loyaltyRoutes);
app.use("/devices", deviceRoutes);
app.use("/admin", adminRoutes);
app.use("/shopify", optionalAuth, rateLimit, shopifyRoutes);
app.use("/users", usersRoutes);
app.use("/products", productsRoutes);
app.use("/orders", ordersRoutes);
app.use("/wishlist", wishlistRoutes);

export default app;
