// backend/src/server.ts
import * as dotenv from "dotenv";
import path from "node:path";
dotenv.config({ path: path.resolve(process.cwd(), ".env"), override: true });
// or simply: import "dotenv/config";

import app from "./app";

const PORT = parseInt(process.env.PORT || '4000', 10);
app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ FaceShine backend running on http://localhost:${PORT}`);
});
