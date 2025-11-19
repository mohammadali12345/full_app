// backend/src/server.ts
import * as dotenv from "dotenv";
import path from "node:path";
// Only load .env file if it exists (for local development)
// On Railway, environment variables are injected directly into process.env
// Don't override existing env vars (Railway's vars take precedence)
dotenv.config({ path: path.resolve(process.cwd(), ".env"), override: false });

import app from "./app";

const PORT = parseInt(process.env.PORT || '4000', 10);
app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ FaceShine backend running on http://localhost:${PORT}`);
});
