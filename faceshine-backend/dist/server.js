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
// backend/src/server.ts
const dotenv = __importStar(require("dotenv"));
const node_path_1 = __importDefault(require("node:path"));
// Only load .env file if it exists (for local development)
// On Railway, environment variables are injected directly into process.env
// Don't override existing env vars (Railway's vars take precedence)
dotenv.config({ path: node_path_1.default.resolve(process.cwd(), ".env"), override: false });
const app_1 = __importDefault(require("./app"));
const runtimeGuard_1 = require("./lib/runtimeGuard");
/** Never honor dev-only webhook overrides in production (even if misconfigured in the host UI). */
if (process.env.NODE_ENV === "production") {
    delete process.env.SKIP_HMAC;
    delete process.env.ALLOW_NONPAID;
}
const PORT = parseInt(process.env.PORT || "4000", 10);
app_1.default.listen(PORT, "0.0.0.0", () => {
    if (process.env.NODE_ENV === "production") {
        console.log(`✅ FaceShine backend listening on 0.0.0.0:${PORT} (use your public HTTPS URL; Render maps traffic to this port)`);
    }
    else {
        console.log(`✅ FaceShine backend running on http://localhost:${PORT}`);
    }
});
process.on("unhandledRejection", (reason) => {
    (0, runtimeGuard_1.safeError)("[server] unhandledRejection", reason);
});
process.on("uncaughtException", (err) => {
    (0, runtimeGuard_1.safeError)("[server] uncaughtException", err);
    (0, runtimeGuard_1.opInfo)("[server] process_exit", { reason: "uncaughtException" });
    process.exit(1);
});
//# sourceMappingURL=server.js.map