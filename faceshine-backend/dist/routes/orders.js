"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const shopify_1 = require("../lib/shopify");
const validateBody_1 = require("../middleware/validateBody");
const bodies_1 = require("../validation/bodies");
const runtimeGuard_1 = require("../lib/runtimeGuard");
const r = (0, express_1.Router)();
// Create order in Shopify
r.post("/create", auth_1.auth, (0, validateBody_1.validateBody)(bodies_1.orderCreateBody), async (req, res) => {
    try {
        const { lineItems, shippingAddress, billingAddress } = req.body;
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        // Get user's Shopify customer ID
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: { shopifyCustomer: true, email: true }
        });
        if (!user?.shopifyCustomer) {
            return res.status(400).json({ error: "User not linked to Shopify customer" });
        }
        // Create checkout in Shopify
        const mutation = `
      mutation checkoutCreate($input: CheckoutCreateInput!) {
        checkoutCreate(input: $input) {
          checkout {
            id
            webUrl
            totalPrice {
              amount
              currencyCode
            }
            lineItems(first: 250) {
              edges {
                node {
                  id
                  title
                  quantity
                  variant {
                    id
                    title
                    price {
                      amount
                      currencyCode
                    }
                  }
                }
              }
            }
          }
          checkoutUserErrors {
            field
            message
          }
        }
      }
    `;
        const input = {
            lineItems: lineItems.map((item) => ({
                variantId: item.variantId,
                quantity: item.quantity
            })),
            email: user.email,
            shippingAddress: shippingAddress,
            billingAddress: billingAddress
        };
        const data = await (0, shopify_1.sf)(mutation, { input });
        if (data.checkoutCreate.checkoutUserErrors.length > 0) {
            (0, runtimeGuard_1.opInfo)("[/orders/create] checkout_user_errors", {
                userId,
                errorsCount: data.checkoutCreate.checkoutUserErrors.length,
            });
            return res.status(400).json({
                error: "Checkout creation failed",
                errors: data.checkoutCreate.checkoutUserErrors
            });
        }
        (0, runtimeGuard_1.opInfo)("[/orders/create] checkout_created", {
            userId,
            lineItemsCount: lineItems.length,
        });
        res.json({
            checkout: data.checkoutCreate.checkout,
            webUrl: data.checkoutCreate.checkout.webUrl
        });
    }
    catch (err) {
        (0, runtimeGuard_1.safeError)("[/orders/create] failed", err);
        res.status(500).json({ error: "Failed to create order" });
    }
});
// Get user's orders
r.get("/my-orders", auth_1.auth, async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: { shopifyCustomer: true }
        });
        (0, runtimeGuard_1.devInfo)("[/orders/my-orders] source", {
            source: "shopify-admin-graphql-customer-orders",
            userId,
            linkedShopifyCustomer: !!user?.shopifyCustomer,
            shopifyCustomer: user?.shopifyCustomer ?? null,
        });
        if (!user?.shopifyCustomer) {
            return res.json({ orders: [] });
        }
        // Admin API: Storefront API only supports customer(customerAccessToken), not customer(id).
        const query = `
      query GetCustomerOrders($customerId: ID!, $first: Int!) {
        customer(id: $customerId) {
          orders(first: $first, sortKey: CREATED_AT, reverse: true) {
            edges {
              node {
                createdAt
                totalPriceSet {
                  shopMoney {
                    amount
                    currencyCode
                  }
                }
                lineItems(first: 250) {
                  edges {
                    node {
                      id
                      title
                      quantity
                      product {
                        title
                        featuredImage {
                          url
                        }
                      }
                      variant {
                        title
                        image {
                          url
                        }
                      }
                      originalUnitPriceSet {
                        shopMoney {
                          amount
                          currencyCode
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    `;
        const first = parseInt(req.query.first) || 20;
        const data = await (0, shopify_1.adminGraphQL)(query, { customerId: user.shopifyCustomer, first });
        const orders = data.customer?.orders?.edges?.map((edge) => {
            const node = edge.node;
            const currency = node.totalPriceSet?.shopMoney?.currencyCode ?? "USD";
            const totalPrice = node.totalPriceSet?.shopMoney ?? {
                amount: "0",
                currencyCode: currency,
            };
            const lineItems = (node.lineItems?.edges ?? []).map((item) => {
                const n = item.node;
                const v = n.variant;
                const money = n.originalUnitPriceSet?.shopMoney;
                return {
                    productTitle: n.product?.title ?? n.title ?? "",
                    variantTitle: v?.title ?? "",
                    imageUrl: v?.image?.url ?? n.product?.featuredImage?.url ?? null,
                    quantity: Number(n.quantity ?? 0),
                    price: {
                        amount: money?.amount ?? "0",
                        currencyCode: money?.currencyCode ?? currency,
                    },
                };
            });
            return {
                createdAt: node.createdAt,
                itemCount: lineItems.reduce((sum, li) => sum + (Number(li.quantity) || 0), 0),
                totalPrice,
                lineItems,
            };
        }) ?? [];
        if (!orders.length) {
            console.warn("[ORDERS EMPTY]: No orders returned for user", userId);
        }
        (0, runtimeGuard_1.opInfo)("[/orders/my-orders] fetched", {
            first,
            ordersLength: orders.length,
            linkedShopifyCustomer: true,
        });
        res.json({ orders });
    }
    catch (_err) {
        (0, runtimeGuard_1.safeError)("[/orders/my-orders] failed", _err);
        res.status(500).json({ error: "Failed to fetch orders" });
    }
});
// Get order details
r.get("/:id", auth_1.auth, async (req, res) => {
    try {
        const orderId = req.params.id;
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: { shopifyCustomer: true }
        });
        if (!user?.shopifyCustomer) {
            return res.status(400).json({ error: "User not linked to Shopify customer" });
        }
        const query = `
      query GetOrder($id: ID!) {
        order(id: $id) {
          id
          name
          createdAt
          updatedAt
          displayFulfillmentStatus
          displayFinancialStatus
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          subtotalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          totalTaxSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          customer {
            id
          }
          shippingAddress {
            firstName
            lastName
            address1
            address2
            city
            province
            country
            zip
          }
          billingAddress {
            firstName
            lastName
            address1
            address2
            city
            province
            country
            zip
          }
          lineItems(first: 250) {
            edges {
              node {
                id
                title
                quantity
                variant {
                  id
                  title
                  image {
                    url
                  }
                }
                originalUnitPriceSet {
                  shopMoney {
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
        }
      }
    `;
        const data = await (0, shopify_1.adminGraphQL)(query, { id: orderId });
        if (!data.order) {
            return res.status(404).json({ error: "Order not found" });
        }
        if (data.order.customer?.id !== user.shopifyCustomer) {
            return res.status(404).json({ error: "Order not found" });
        }
        const o = data.order;
        const currency = o.totalPriceSet?.shopMoney?.currencyCode ?? "USD";
        res.json({
            id: o.id,
            name: o.name,
            createdAt: o.createdAt,
            updatedAt: o.updatedAt,
            totalPrice: o.totalPriceSet?.shopMoney ?? { amount: "0", currencyCode: currency },
            subtotalPrice: o.subtotalPriceSet?.shopMoney,
            totalTax: o.totalTaxSet?.shopMoney,
            fulfillmentStatus: String(o.displayFulfillmentStatus ?? ""),
            financialStatus: String(o.displayFinancialStatus ?? ""),
            shippingAddress: o.shippingAddress,
            billingAddress: o.billingAddress,
            lineItems: (o.lineItems?.edges ?? []).map((item) => {
                const n = item.node;
                const v = n.variant;
                const money = n.originalUnitPriceSet?.shopMoney;
                return {
                    id: n.id,
                    title: n.title,
                    quantity: n.quantity,
                    variant: {
                        id: v?.id ?? "",
                        title: v?.title ?? "",
                        image: v?.image?.url,
                        price: {
                            amount: money?.amount ?? "0",
                            currencyCode: money?.currencyCode ?? currency,
                        },
                    },
                };
            }),
        });
    }
    catch (err) {
        (0, runtimeGuard_1.safeError)("[/orders/:id] failed", err);
        res.status(500).json({ error: "Failed to fetch order" });
    }
});
exports.default = r;
//# sourceMappingURL=orders.js.map