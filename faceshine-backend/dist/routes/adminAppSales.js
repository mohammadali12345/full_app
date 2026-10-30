"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const adminOnly_1 = require("../middleware/adminOnly");
const appUsers_1 = require("../lib/appUsers");
const r = (0, express_1.Router)();
function parseAmount(s) {
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
}
function escapeCsvCell(value) {
    if (/[",\n\r]/.test(value)) {
        return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
}
function formatLineItemsForCsv(lineItems) {
    if (!Array.isArray(lineItems))
        return "";
    return lineItems
        .map((li) => {
        const price = li.unitPrice ?? "";
        return `${li.title} x${li.quantity}${price ? `@${price}` : ""}`;
    })
        .join(" | ");
}
function mapAppOrderRow(o) {
    const orderLabel = o.orderName ??
        (o.orderNumber != null ? `#${o.orderNumber}` : o.shopifyOrderId);
    return {
        id: o.id,
        shopifyOrderId: o.shopifyOrderId,
        orderNumber: o.orderNumber,
        orderName: orderLabel,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        total: parseAmount(o.totalAmount),
        totalAmount: o.totalAmount,
        currency: o.currency,
        financialStatus: o.financialStatus,
        fulfillmentStatus: o.fulfillmentStatus,
        orderDate: (o.orderCreatedAt ?? o.createdAt).toISOString(),
        lineItems: o.lineItems,
    };
}
/** GET /admin/app-sales/summary */
r.get("/app-sales/summary", auth_1.auth, adminOnly_1.adminOnly, async (_req, res) => {
    try {
        const orders = await prisma_1.prisma.appOrder.findMany({
            where: { source: appUsers_1.FACE_SHINE_APP_SOURCE },
            select: {
                totalAmount: true,
                customerEmail: true,
            },
        });
        const totalOrders = orders.length;
        let totalRevenue = 0;
        const emails = new Set();
        for (const o of orders) {
            totalRevenue += parseAmount(o.totalAmount);
            if (o.customerEmail)
                emails.add(o.customerEmail.toLowerCase());
        }
        const uniqueCustomers = emails.size;
        const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
        res.json({
            totalOrders,
            totalRevenue: Math.round(totalRevenue * 100) / 100,
            uniqueCustomers,
            averageOrderValue: Math.round(averageOrderValue * 100) / 100,
        });
    }
    catch {
        res.status(500).json({ error: "Failed to fetch app sales summary" });
    }
});
/** GET /admin/app-sales */
r.get("/app-sales", auth_1.auth, adminOnly_1.adminOnly, async (req, res) => {
    try {
        const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? "25"), 10) || 25));
        const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
        const financialStatus = typeof req.query.financialStatus === "string"
            ? req.query.financialStatus.trim()
            : "";
        const fulfillmentStatus = typeof req.query.fulfillmentStatus === "string"
            ? req.query.fulfillmentStatus.trim()
            : "";
        const where = {
            source: appUsers_1.FACE_SHINE_APP_SOURCE,
        };
        if (q) {
            where.OR = [
                { orderName: { contains: q, mode: "insensitive" } },
                { customerEmail: { contains: q, mode: "insensitive" } },
                { customerName: { contains: q, mode: "insensitive" } },
                { shopifyOrderId: { contains: q } },
            ];
            if (/^\d+$/.test(q)) {
                where.OR.push({ orderNumber: parseInt(q, 10) });
            }
        }
        if (financialStatus) {
            where.financialStatus = financialStatus;
        }
        if (fulfillmentStatus) {
            where.fulfillmentStatus = fulfillmentStatus;
        }
        const [total, rows] = await Promise.all([
            prisma_1.prisma.appOrder.count({ where }),
            prisma_1.prisma.appOrder.findMany({
                where,
                orderBy: [{ orderCreatedAt: "desc" }, { createdAt: "desc" }],
                skip: (page - 1) * limit,
                take: limit,
            }),
        ]);
        res.json({
            total,
            page,
            limit,
            items: rows.map(mapAppOrderRow),
        });
    }
    catch {
        res.status(500).json({ error: "Failed to fetch app sales" });
    }
});
/** GET /admin/app-sales/export.csv — must be registered before /:id */
r.get("/app-sales/export.csv", auth_1.auth, adminOnly_1.adminOnly, async (req, res) => {
    try {
        const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
        const where = {
            source: appUsers_1.FACE_SHINE_APP_SOURCE,
        };
        if (q) {
            where.OR = [
                { orderName: { contains: q, mode: "insensitive" } },
                { customerEmail: { contains: q, mode: "insensitive" } },
                { customerName: { contains: q, mode: "insensitive" } },
            ];
        }
        const rows = await prisma_1.prisma.appOrder.findMany({
            where,
            orderBy: [{ orderCreatedAt: "desc" }, { createdAt: "desc" }],
        });
        const header = "Order Number,Date,Customer Name,Customer Email,Total,Currency,Payment Status,Fulfillment Status,Products\n";
        const lines = rows.map((o) => {
            const orderLabel = o.orderName ??
                (o.orderNumber != null ? `#${o.orderNumber}` : o.shopifyOrderId);
            const date = (o.orderCreatedAt ?? o.createdAt).toISOString();
            return [
                escapeCsvCell(orderLabel),
                escapeCsvCell(date),
                escapeCsvCell(o.customerName ?? ""),
                escapeCsvCell(o.customerEmail ?? ""),
                escapeCsvCell(o.totalAmount),
                escapeCsvCell(o.currency),
                escapeCsvCell(o.financialStatus ?? ""),
                escapeCsvCell(o.fulfillmentStatus ?? ""),
                escapeCsvCell(formatLineItemsForCsv(o.lineItems)),
            ].join(",");
        });
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="faceshine_app_sales.csv"');
        res.send(header + lines.join("\n"));
    }
    catch {
        res.status(500).json({ error: "Failed to export app sales" });
    }
});
/** GET /admin/app-sales/:id */
r.get("/app-sales/:id", auth_1.auth, adminOnly_1.adminOnly, async (req, res) => {
    try {
        const idParam = req.params.id;
        if (!idParam) {
            return res.status(400).json({ error: "Order ID is required" });
        }
        const row = await prisma_1.prisma.appOrder.findFirst({
            where: {
                source: appUsers_1.FACE_SHINE_APP_SOURCE,
                OR: [{ id: idParam }, { shopifyOrderId: idParam }],
            },
        });
        if (!row) {
            return res.status(404).json({ error: "App order not found" });
        }
        res.json(mapAppOrderRow(row));
    }
    catch {
        res.status(500).json({ error: "Failed to fetch app order" });
    }
});
exports.default = r;
//# sourceMappingURL=adminAppSales.js.map