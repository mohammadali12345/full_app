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

// App routes
app.use("/auth", authRoutes);
app.use("/loyalty", loyaltyRoutes);
app.use("/devices", deviceRoutes);
app.use("/admin", adminRoutes);
app.use("/shopify", shopifyRoutes);
app.use("/users", usersRoutes);
app.use("/products", productsRoutes);
app.use("/orders", ordersRoutes);
app.use("/wishlist", wishlistRoutes);

export default app;
