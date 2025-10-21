import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";

export interface Product {
    id: string;
    title: string;
    description: string;
    handle: string;
    images: Array<{
        id: string;
        url: string;
        altText?: string;
    }>;
    variants: Array<{
        id: string;
        title: string;
        price: {
            amount: string;
            currencyCode: string;
        };
        availableForSale: boolean;
        inventoryQuantity?: number;
        selectedOptions?: Array<{
            name: string;
            value: string;
        }>;
    }>;
    priceRange: {
        minVariantPrice: {
            amount: string;
            currencyCode: string;
        };
        maxVariantPrice: {
            amount: string;
            currencyCode: string;
        };
    };
    options?: Array<{
        id: string;
        name: string;
        values: string[];
    }>;
}

export interface ProductsResponse {
    products: Product[];
    pageInfo: {
        hasNextPage: boolean;
        endCursor?: string;
    };
}

export async function getProducts(params?: {
    first?: number;
    after?: string;
}): Promise<ProductsResponse> {
    const queryParams = new URLSearchParams();
    if (params?.first) queryParams.append('first', params.first.toString());
    if (params?.after) queryParams.append('after', params.after);

    const url = `${endpoints.products.list}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return apiFetch<ProductsResponse>(url);
}

export async function getProduct(id: string): Promise<Product> {
    return apiFetch<Product>(endpoints.products.byId(id));
}

export async function searchProducts(params: {
    query: string;
    first?: number;
    after?: string;
}): Promise<ProductsResponse> {
    const queryParams = new URLSearchParams();
    if (params.first) queryParams.append('first', params.first.toString());
    if (params.after) queryParams.append('after', params.after);

    const url = `${endpoints.products.search(params.query)}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return apiFetch<ProductsResponse>(url);
}
