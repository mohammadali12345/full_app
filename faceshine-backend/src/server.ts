// backend/src/server.ts
import * as dotenv from "dotenv";
import path from "node:path";
// Only load .env file if it exists (for local development)
// On Railway, environment variables are injected directly into process.env
// Don't override existing env vars (Railway's vars take precedence)
dotenv.config({ path: path.resolve(process.cwd(), ".env"), override: false });

import app from "./app";

if (process.env.NODE_ENV === "production") {
    if (process.env.SKIP_HMAC === "1") {
        console.error("[security] SKIP_HMAC=1 in production — Shopify webhooks are not verified. Remove it on Render.");
    }
    if (process.env.ALLOW_NONPAID === "1") {
        console.warn("[security] ALLOW_NONPAID=1 in production — unpaid orders may award loyalty. Remove for real stores.");
    }
}

const PORT = parseInt(process.env.PORT || '4000', 10);
app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ FaceShine backend running on http://localhost:${PORT}`);
});
