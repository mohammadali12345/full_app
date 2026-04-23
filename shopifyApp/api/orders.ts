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

type MyOrdersCacheEntry = {
    timestamp: number;
    data: OrdersResponse;
};

const MY_ORDERS_CACHE_TTL_MS = 5000;
const myOrdersInFlight = new Map<string, Promise<OrdersResponse>>();
const myOrdersCache = new Map<string, MyOrdersCacheEntry>();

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
    const now = Date.now();
    const cached = myOrdersCache.get(url);
    if (cached && now - cached.timestamp < MY_ORDERS_CACHE_TTL_MS) {
        return cached.data;
    }

    const inFlight = myOrdersInFlight.get(url);
    if (inFlight) return inFlight;

    const request = apiFetch<OrdersResponse>(url)
        .then((data) => {
            myOrdersCache.set(url, { timestamp: Date.now(), data });
            return data;
        })
        .finally(() => {
            myOrdersInFlight.delete(url);
        });

    myOrdersInFlight.set(url, request);
    return request;
}

export async function getOrder(id: string): Promise<Order> {
    return apiFetch<Order>(endpoints.orders.byId(id));
}
