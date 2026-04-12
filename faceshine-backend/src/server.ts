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
        console.warn(
            "[security] SKIP_HMAC=1 is set on the host but is ignored in production (webhooks always verify HMAC). Remove SKIP_HMAC from Render to avoid confusion."
        );
        delete process.env.SKIP_HMAC;
    }
    if (process.env.ALLOW_NONPAID === "1") {
        console.warn(
            "[security] ALLOW_NONPAID=1 has no effect in production (webhooks ignore it). Remove it to avoid confusion."
        );
    }
}

const PORT = parseInt(process.env.PORT || "4000", 10);
app.listen(PORT, "0.0.0.0", () => {
    if (process.env.NODE_ENV === "production") {
        console.log(
            `✅ FaceShine backend listening on 0.0.0.0:${PORT} (use your public HTTPS URL; Render maps traffic to this port)`
        );
    } else {
        console.log(`✅ FaceShine backend running on http://localhost:${PORT}`);
    }
});
