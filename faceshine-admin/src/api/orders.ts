import api from "./client";

export type OrderItem = {
    id: string;
    title: string;
    quantity: number;
    price: number; // per unit
};

export type OrderRow = {
    id: string;
    status: "pending" | "paid" | "fulfilled" | "refunded" | "cancelled";
    total: number;
    currency: string;
    createdAt: string;
    customerEmail?: string;
};

export type OrderDetail = OrderRow & {
    items: OrderItem[];
    shippingAddress?: string;
    paymentStatus?: string;
    notes?: string;
};

export const listOrders = (q?: { status?: string; from?: string; to?: string }) =>
    api.get<OrderRow[]>("/admin/orders", { params: q }).then(r => r.data);

export const getOrder = (id: string) =>
    api.get<OrderDetail>(`/admin/orders/${id}`).then(r => r.data);

export const refundOrder = (id: string) =>
    api.post<{ ok: true }>(`/admin/orders/${id}/refund`, {}).then(r => r.data);

export const markFulfilled = (id: string) =>
    api.post<{ ok: true }>(`/admin/orders/${id}/fulfill`, {}).then(r => r.data);

export const cancelOrder = (id: string) =>
    api.post<{ ok: true }>(`/admin/orders/${id}/cancel`, {}).then(r => r.data);
