import { safeError } from "./runtimeGuard";

type GraphQLResponse<T> = {
    data?: T;
    errors?: Array<{ message: string;[k: string]: unknown }>;
};

const shopDomain = process.env.SHOPIFY_STORE_DOMAIN;
const apiVersion = process.env.SHOPIFY_API_VERSION || "2023-10";

/** Admin GraphQL — required for customer/order queries by ID (Storefront API uses access tokens only). */
export async function adminGraphQL<T = any>(
    query: string,
    variables: Record<string, unknown> = {}
): Promise<T> {
    const token = process.env.SHOPIFY_ADMIN_TOKEN || "";
    if (!shopDomain || !token) {
        throw new Error("Missing SHOPIFY_STORE_DOMAIN or SHOPIFY_ADMIN_TOKEN");
    }
    const url = `https://${shopDomain}/admin/api/${apiVersion}/graphql.json`;

    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Access-Token": token,
        },
        body: JSON.stringify({ query, variables }),
    });

    if (!res.ok) {
        const errorText = await res.text();
        safeError("Shopify Admin API HTTP error", new Error(`status ${res.status} bodyLength ${errorText.length}`));
        throw new Error(`Shopify Admin API error ${res.status}: ${errorText}`);
    }

    const json = (await res.json()) as GraphQLResponse<T>;

    if (json.errors?.length) {
        const firstError = json.errors[0] ?? { message: "Unknown error" };
        throw new Error(`Shopify Admin GraphQL: ${firstError.message}`);
    }

    if (!json.data) {
        throw new Error("Shopify Admin GraphQL: no data returned");
    }

    return json.data as T;
}

export async function sf<T = any>(
    query: string,
    variables: Record<string, unknown> = {}
): Promise<T> {
    const url = `https://${process.env.SHOPIFY_STORE_DOMAIN}/api/2023-10/graphql.json`;

    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Storefront-Access-Token": process.env.SHOPIFY_STOREFRONT_TOKEN!,
        },
        body: JSON.stringify({ query, variables }),
    });

    if (!res.ok) {
        const errorText = await res.text();
        safeError("Shopify Storefront HTTP error", new Error(`status ${res.status} bodyLength ${errorText.length}`));
        throw new Error(`Shopify error ${res.status}: ${errorText}`);
    }

    const json = (await res.json()) as GraphQLResponse<T>;

    if (json.errors?.length) {
        const firstError = json.errors[0] ?? { message: "Unknown error" };
        throw new Error(`Shopify GraphQL: ${firstError.message}`);
    }

    if (!json.data) {
        throw new Error("Shopify GraphQL: no data returned");
    }

    // ✅ FIX HERE: explicitly return `json.data as T`
    return json.data as T;
}
