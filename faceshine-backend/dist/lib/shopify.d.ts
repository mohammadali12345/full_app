/** Admin GraphQL — required for customer/order queries by ID (Storefront API uses access tokens only). */
export declare function adminGraphQL<T = any>(query: string, variables?: Record<string, unknown>): Promise<T>;
export declare function sf<T = any>(query: string, variables?: Record<string, unknown>): Promise<T>;
//# sourceMappingURL=shopify.d.ts.map