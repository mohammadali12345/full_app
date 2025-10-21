type GraphQLResponse<T> = {
    data?: T;
    errors?: Array<{ message: string;[k: string]: unknown }>;
};

export async function sf<T = unknown>(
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
        console.error("Shopify error response:", errorText);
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
