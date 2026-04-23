// backend/src/server.ts
import * as dotenv from "dotenv";
import path from "node:path";
// Only load .env file if it exists (for local development)
// On Railway, environment variables are injected directly into process.env
// Don't override existing env vars (Railway's vars take precedence)
dotenv.config({ path: path.resolve(process.cwd(), ".env"), override: false });

import app from "./app";
import { opInfo, safeError } from "./lib/runtimeGuard";

/** Never honor dev-only webhook overrides in production (even if misconfigured in the host UI). */
if (process.env.NODE_ENV === "production") {
    delete process.env.SKIP_HMAC;
    delete process.env.ALLOW_NONPAID;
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

process.on("unhandledRejection", (reason) => {
    safeError("[server] unhandledRejection", reason);
});

process.on("uncaughtException", (err) => {
    safeError("[server] uncaughtException", err);
    opInfo("[server] process_exit", { reason: "uncaughtException" });
    process.exit(1);
});
