import api from "./client";

export type AppSalesSummary = {
  totalOrders: number;
  totalRevenue: number;
  uniqueCustomers: number;
  averageOrderValue: number;
};

export type AppOrderLineItem = {
  shopifyLineItemId: string | null;
  title: string;
  quantity: number;
  unitPrice: string | null;
  sku: string | null;
  variantId: string | null;
};

export type AppOrderRow = {
  id: string;
  shopifyOrderId: string;
  orderNumber: number | null;
  orderName: string;
  customerName: string | null;
  customerEmail: string | null;
  total: number;
  totalAmount: string;
  currency: string;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  orderDate: string;
  lineItems: AppOrderLineItem[];
};

export type AppSalesListResponse = {
  total: number;
  page: number;
  limit: number;
  items: AppOrderRow[];
};

export const getAppSalesSummary = () =>
  api.get<AppSalesSummary>("/admin/app-sales/summary").then((r) => r.data);

export const listAppSales = (params: {
  page?: number;
  limit?: number;
  q?: string;
  financialStatus?: string;
  fulfillmentStatus?: string;
}) => api.get<AppSalesListResponse>("/admin/app-sales", { params }).then((r) => r.data);

export const getAppOrder = (id: string) =>
  api.get<AppOrderRow>(`/admin/app-sales/${id}`).then((r) => r.data);

export async function downloadAppSalesCsv(q?: string) {
  const res = await api.get<string>("/admin/app-sales/export.csv", {
    params: q ? { q } : undefined,
    responseType: "text",
  });
  const blob = new Blob([res.data], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "faceshine_app_sales.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
