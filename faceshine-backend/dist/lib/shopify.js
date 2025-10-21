"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sf = sf;
async function sf(query, variables = {}) {
    const url = `https://${process.env.SHOPIFY_STORE_DOMAIN}/api/2023-10/graphql.json`;
    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Storefront-Access-Token": process.env.SHOPIFY_STOREFRONT_TOKEN,
        },
        body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) {
        const errorText = await res.text();
        console.error("Shopify error response:", errorText);
        throw new Error(`Shopify error ${res.status}: ${errorText}`);
    }
    const json = (await res.json());
    if (json.errors?.length) {
        const firstError = json.errors[0] ?? { message: "Unknown error" };
        throw new Error(`Shopify GraphQL: ${firstError.message}`);
    }
    if (!json.data) {
        throw new Error("Shopify GraphQL: no data returned");
    }
    // ✅ FIX HERE: explicitly return `json.data as T`
    return json.data;
}
//# sourceMappingURL=shopify.js.map