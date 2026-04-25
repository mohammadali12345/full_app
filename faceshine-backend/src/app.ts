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
import { rateLimit } from "./middleware/rateLimit";
import { IS_PRODUCTION, devInfo, safeWarn } from "./lib/runtimeGuard";

const app = express();

app.use(helmet());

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
