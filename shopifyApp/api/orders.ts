import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";

export interface OrderLineItem {
    id: string;
    title: string;
    quantity: number;
    variant: {
        id: string;
        title: string;
        image?: string;
        price: {
            amount: string;
            currencyCode: string;
        };
    };
}

export interface Order {
    id: string;
    name: string;
    createdAt: string;
    updatedAt?: string;
    totalPrice: {
        amount: string;
        currencyCode: string;
    };
    subtotalPrice?: {
        amount: string;
        currencyCode: string;
    };
    totalTax?: {
        amount: string;
        currencyCode: string;
    };
    fulfillmentStatus: string;
    financialStatus: string;
    shippingAddress?: {
        firstName?: string;
        lastName?: string;
        address1?: string;
        address2?: string;
        city?: string;
        province?: string;
        country?: string;
        zip?: string;
    };
    billingAddress?: {
        firstName?: string;
        lastName?: string;
        address1?: string;
        address2?: string;
        city?: string;
        province?: string;
        country?: string;
        zip?: string;
    };
    lineItems: OrderLineItem[];
}

export interface OrdersResponse {
    orders: Order[];
}

export interface CheckoutLineItem {
    variantId: string;
    quantity: number;
}

export interface Address {
    firstName: string;
    lastName: string;
    address1: string;
    address2?: string;
    city: string;
    province: string;
    country: string;
    zip: string;
}

export interface CreateOrderRequest {
    lineItems: CheckoutLineItem[];
    shippingAddress: Address;
    billingAddress: Address;
}

export interface CheckoutResponse {
    checkout: {
        id: string;
        webUrl: string;
        totalPrice: {
            amount: string;
            currencyCode: string;
        };
        lineItems: {
            edges: Array<{
                node: {
                    id: string;
                    title: string;
                    quantity: number;
                    variant: {
                        id: string;
                        title: string;
                        price: {
                            amount: string;
                            currencyCode: string;
                        };
                    };
                };
            }>;
        };
    };
    webUrl: string;
}

export async function createOrder(params: CreateOrderRequest): Promise<CheckoutResponse> {
    return apiFetch<CheckoutResponse>(endpoints.orders.create, {
        method: "POST",
        body: JSON.stringify(params),
    });
}

export async function getMyOrders(params?: {
    first?: number;
}): Promise<OrdersResponse> {
    const queryParams = new URLSearchParams();
    if (params?.first) queryParams.append('first', params.first.toString());

    const url = `${endpoints.orders.myOrders}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return apiFetch<OrdersResponse>(url);
}

export async function getOrder(id: string): Promise<Order> {
    return apiFetch<Order>(endpoints.orders.byId(id));
}
