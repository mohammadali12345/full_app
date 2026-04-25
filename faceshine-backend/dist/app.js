"use strict";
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
const runtimeGuard_1 = require("./lib/runtimeGuard");
const app = (0, express_1.default)();
app.use((0, helmet_1.default)());
/** Comma-separated list, e.g. https://admin.yoursite.com,http://localhost:5173 */
function buildCorsOrigin() {
    const raw = process.env.CORS_ORIGINS?.trim();
    if (!raw) {
        if (runtimeGuard_1.IS_PRODUCTION) {
            (0, runtimeGuard_1.safeWarn)("[cors] CORS_ORIGINS not set — browser Origins rejected (non-browser clients unchanged)");
            return (origin, cb) => {
                if (!origin)
                    return cb(null, true);
                cb(new Error("Not allowed by CORS"));
            };
        }
        (0, runtimeGuard_1.devInfo)("[cors] CORS_ORIGINS not set — allowing all origins (development only)");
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