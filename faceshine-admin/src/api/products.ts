import api from "./client";

/** Read-only Shopify catalog for the admin. Products are created and edited in Shopify. */
export type ProductRow = {
  id: string;
  title: string;
  handle: string;
  image: string | null;
  price: number;
  sku: string | null;
  /** Sum of tracked variant inventory; null when unknown. */
  inventory: number | null;
  status: "active" | "draft";
};

export type ProductPage = { products: ProductRow[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };

export const listProducts = (q: { search?: string; after?: string | null; first?: number } = {}) =>
  api
    .get<ProductPage>("/admin/products", { params: { search: q.search || undefined, after: q.after || undefined, first: q.first ?? 25 } })
    .then((r) => r.data);
