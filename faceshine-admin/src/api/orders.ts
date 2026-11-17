import api from "./client";

/**
 * "Orders" derived by the backend from loyalty entries (reason "order_paid"): one row per paid order
 * that earned points. Status is always "paid"; items are not stored. Real order data (line items,
 * payment and fulfilment status) is in App orders (/admin/app-sales).
 */
export type OrderRow = {
  id: string;
  status: "paid";
  total: number;
  currency: string;
  createdAt: string;
  customerEmail?: string;
};

export type OrderDetail = OrderRow & {
  customerName?: string | null;
  items: unknown[];
  shippingAddress?: string;
  paymentStatus?: string;
  notes?: string;
};

export const listOrders = () => api.get<OrderRow[]>("/admin/orders").then((r) => r.data);

export const getOrder = (id: string) => api.get<OrderDetail>(`/admin/orders/${encodeURIComponent(id)}`).then((r) => r.data);
