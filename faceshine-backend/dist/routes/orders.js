"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const shopify_1 = require("../lib/shopify");
const r = (0, express_1.Router)();
// Create order in Shopify
r.post("/create", auth_1.auth, async (req, res) => {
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
            return res.status(400).json({
                error: "Checkout creation failed",
                errors: data.checkoutCreate.checkoutUserErrors
            });
        }
        res.json({
            checkout: data.checkoutCreate.checkout,
            webUrl: data.checkoutCreate.checkout.webUrl
        });
    }
    catch (err) {
        console.error("[/orders/create] error:", err);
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
        if (!user?.shopifyCustomer) {
            return res.json({ orders: [] });
        }
        // Get orders from Shopify
        const query = `
      query GetCustomerOrders($customerId: ID!, $first: Int!) {
        customer(id: $customerId) {
          orders(first: $first) {
            edges {
              node {
                id
                name
                createdAt
                totalPrice {
                  amount
                  currencyCode
                }
                fulfillmentStatus
                financialStatus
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
                        price {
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
        console.log("[orders/my-orders] Fetching orders for customer:", user.shopifyCustomer);
        const data = await (0, shopify_1.sf)(query, { customerId: user.shopifyCustomer, first });
        console.log("[orders/my-orders] Shopify response:", {
            hasCustomer: !!data.customer,
            ordersCount: data.customer?.orders?.edges?.length || 0,
        });
        const orders = data.customer?.orders?.edges?.map((edge) => ({
            id: edge.node.id,
            name: edge.node.name,
            createdAt: edge.node.createdAt,
            totalPrice: edge.node.totalPrice,
            fulfillmentStatus: edge.node.fulfillmentStatus,
            financialStatus: edge.node.financialStatus,
            lineItems: edge.node.lineItems.edges.map((item) => ({
                id: item.node.id,
                title: item.node.title,
                quantity: item.node.quantity,
                variant: {
                    id: item.node.variant.id,
                    title: item.node.variant.title,
                    image: item.node.variant.image?.url,
                    price: item.node.variant.price
                }
            }))
        })) || [];
        res.json({ orders });
    }
    catch (err) {
        console.error("[/orders/my-orders] error:", err);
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
          totalPrice {
            amount
            currencyCode
          }
          subtotalPrice {
            amount
            currencyCode
          }
          totalTax {
            amount
            currencyCode
          }
          fulfillmentStatus
          financialStatus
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
                  price {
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
        const data = await (0, shopify_1.sf)(query, { id: orderId });
        if (!data.order) {
            return res.status(404).json({ error: "Order not found" });
        }
        res.json({
            id: data.order.id,
            name: data.order.name,
            createdAt: data.order.createdAt,
            updatedAt: data.order.updatedAt,
            totalPrice: data.order.totalPrice,
            subtotalPrice: data.order.subtotalPrice,
            totalTax: data.order.totalTax,
            fulfillmentStatus: data.order.fulfillmentStatus,
            financialStatus: data.order.financialStatus,
            shippingAddress: data.order.shippingAddress,
            billingAddress: data.order.billingAddress,
            lineItems: data.order.lineItems.edges.map((item) => ({
                id: item.node.id,
                title: item.node.title,
                quantity: item.node.quantity,
                variant: {
                    id: item.node.variant.id,
                    title: item.node.variant.title,
                    image: item.node.variant.image?.url,
                    price: item.node.variant.price
                }
            }))
        });
    }
    catch (err) {
        console.error("[/orders/:id] error:", err);
        res.status(500).json({ error: "Failed to fetch order" });
    }
});
exports.default = r;
//# sourceMappingURL=orders.js.map