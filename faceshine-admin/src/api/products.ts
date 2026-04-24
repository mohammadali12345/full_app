    import api from "./client";

    export type ProductRow = {
    id: string;
    title: string;
    price: number;
    sku?: string;
    inventory?: number;
    status?: "active" | "draft";
    createdAt: string;
    };

    export type ProductPayload = {
    title: string;
    description?: string;
    price: number;
    sku?: string;
    inventory?: number;
    tags?: string[];
    };

    export const listProducts = (q?: { search?: string; status?: string }) =>
    api
        .get<{ products?: ProductRow[] } | ProductRow[]>("/admin/products", { params: q })
        .then((r) => (Array.isArray(r.data) ? r.data : r.data.products ?? []));

    export const getProduct = (id: string) =>
    api.get<ProductRow & { description?: string; images?: string[] }>(`/admin/products/${id}`).then(r => r.data);

    export const createProduct = (body: ProductPayload) =>
    api.post<{ id: string }>("/admin/products", body).then(r => r.data);

    export const updateProduct = (id: string, body: Partial<ProductPayload>) =>
    api.put<{ ok: true }>(`/admin/products/${id}`, body).then(r => r.data);

    export const deleteProduct = (id: string) =>
    api.delete<{ ok: true }>(`/admin/products/${id}`).then(r => r.data);


    export const syncShopify = () =>
    api.post<{ imported: number }>("/admin/products/sync", {}).then(r => r.data);
