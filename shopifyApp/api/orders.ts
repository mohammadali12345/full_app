import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";

export interface OrderLineItem {
    id: string;
    title: string;
    productTitle: string;
    variantTitle: string;
    imageUrl?: string;
    quantity: number;
    price: {
        amount: string;
        currencyCode: string;
    };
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
    itemCount: number;
    totalPrice: {
        amount: string;
        currencyCode: string;
    };
    financialStatus: string;
    fulfillmentStatus: string;
    subtotalPrice: {
        amount: string;
        currencyCode: string;
    };
    totalTax: {
        amount: string;
        currencyCode: string;
    };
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
    lineItems: OrderLineItem[];
}

export interface OrdersResponse {
    orders: Order[];
}

type RawRecord = Record<string, any>;

function normalizeOrderLineItem(item: RawRecord): OrderLineItem {
    const fallbackPriceAmount =
        item?.price?.amount ??
        item?.variant?.price?.amount ??
        item?.variant?.price ??
        item?.price ??
        "0";
    const fallbackCurrency =
        item?.price?.currencyCode ??
        item?.variant?.price?.currencyCode ??
        "USD";
    const rawImage =
        item?.imageUrl ??
        item?.variant?.image?.url ??
        item?.variant?.image ??
        item?.image;
    const fallbackImage = typeof rawImage === "string" ? rawImage : undefined;
    const fallbackTitle =
        item?.productTitle ??
        item?.title ??
        item?.name ??
        "Item";
    const fallbackVariantTitle =
        item?.variantTitle ??
        item?.variant?.title ??
        "";

    return {
        id: String(item?.id ?? item?._id ?? item?.lineItemId ?? ""),
        title: String(fallbackTitle),
        productTitle: String(fallbackTitle),
        variantTitle: String(fallbackVariantTitle),
        imageUrl: fallbackImage,
        quantity: Number(item?.quantity ?? 1),
        price: {
            amount: String(fallbackPriceAmount),
            currencyCode: String(fallbackCurrency),
        },
        variant: {
            id: String(item?.variant?.id ?? item?.variantId ?? ""),
            title: String(fallbackVariantTitle),
            image: fallbackImage,
            price: {
                amount: String(fallbackPriceAmount),
                currencyCode: String(fallbackCurrency),
            },
        },
    };
}

function normalizeOrder(order: RawRecord): Order {
    const lineItemsRaw = Array.isArray(order?.lineItems)
        ? order.lineItems
        : Array.isArray(order?.line_items)
            ? order.line_items
            : [];
    const normalizedLineItems = lineItemsRaw.map(normalizeOrderLineItem);
    const totalAmount =
        order?.totalPrice?.amount ??
        order?.total_price?.amount ??
        order?.totalPrice ??
        order?.total_price ??
        "0";
    const totalCurrency =
        order?.totalPrice?.currencyCode ??
        order?.total_price?.currencyCode ??
        "USD";

    return {
        id: String(order?.id ?? order?._id ?? order?.orderId ?? ""),
        name: String(order?.name ?? order?.orderName ?? ""),
        createdAt: String(order?.createdAt ?? new Date().toISOString()),
        itemCount: Number(order?.itemCount ?? normalizedLineItems.length),
        totalPrice: {
            amount: String(totalAmount),
            currencyCode: String(totalCurrency),
        },
        financialStatus: String(order?.financialStatus ?? order?.financial_status ?? ""),
        fulfillmentStatus: String(order?.fulfillmentStatus ?? order?.fulfillment_status ?? ""),
        subtotalPrice: {
            amount: String(
                order?.subtotalPrice?.amount ??
                order?.subtotal_price?.amount ??
                order?.subtotalPrice ??
                order?.subtotal_price ??
                "0"
            ),
            currencyCode: String(
                order?.subtotalPrice?.currencyCode ??
                order?.subtotal_price?.currencyCode ??
                totalCurrency
            ),
        },
        totalTax: {
            amount: String(
                order?.totalTax?.amount ??
                order?.total_tax?.amount ??
                order?.totalTax ??
                order?.total_tax ??
                "0"
            ),
            currencyCode: String(
                order?.totalTax?.currencyCode ??
                order?.total_tax?.currencyCode ??
                totalCurrency
            ),
        },
        shippingAddress: order?.shippingAddress ?? order?.shipping_address,
        lineItems: normalizedLineItems,
    };
}

function normalizeOrdersResponse(data: any): OrdersResponse {
    const rawOrders = Array.isArray(data?.orders)
        ? data.orders
        : Array.isArray(data?.data?.orders)
            ? data.data.orders
            : Array.isArray(data)
                ? data
                : [];

    return {
        orders: rawOrders.map(normalizeOrder),
    };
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

    const request = apiFetch<any>(url)
        .then((data) => {
            const normalized = normalizeOrdersResponse(data);
            myOrdersCache.set(url, { timestamp: Date.now(), data: normalized });
            return normalized;
        })
        .finally(() => {
            myOrdersInFlight.delete(url);
        });

    myOrdersInFlight.set(url, request);
    return request;
}

export async function getOrder(id: string): Promise<Order> {
    const data = await apiFetch<any>(endpoints.orders.byId(id));
    return normalizeOrder(data);
}
