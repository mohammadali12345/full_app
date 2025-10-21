// test-webhook.js
    

require("dotenv/config"); // loads faceshine-backend/.env
    const crypto = require("node:crypto");
    const http = require("node:http");

    // Use the same secret your backend uses (from .env)
    const secret = process.env.SHOPIFY_WEBHOOK_SECRET || "dev_secret";

    // <<< EDIT THESE TWO LINES >>>
    const TEST_EMAIL = "buyer@your-real-email.com"; // the user you want to credit
    const TOTAL = "26.00"; // points = floor(TOTAL)

    // Build a minimal "paid" style payload
    const body = Buffer.from(JSON.stringify({
    id: 999999999,
    order_number: 12345,
    email: TEST_EMAIL,
    total_price: TOTAL,
    financial_status: "paid",                  // works even if your code doesn't check
    customer: {
        id: "gid://shopify/Customer/999",
        first_name: "Test",
        last_name: "Buyer",
        email: TEST_EMAIL
    }
    }));

    // Sign like Shopify
    const hmac = crypto.createHmac("sha256", secret).update(body).digest("base64");

    // POST to your local webhook
    const req = http.request(
    { method: "POST", hostname: "localhost", port: 4000, path: "/webhooks/shopify/orders-paid",
        headers: {
        "Content-Type": "application/json",
        "X-Shopify-Hmac-Sha256": hmac,
        "Content-Length": body.length
        } },
    res => {
        res.setEncoding("utf8");
        res.on("data", d => process.stdout.write(d));
        res.on("end", () => console.log("\nStatus:", res.statusCode));
    }
    );
    req.on("error", console.error);
    req.write(body); req.end();
