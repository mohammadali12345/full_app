    import api from "./client";

    export type Summary = { users: number; orders: number; sales: number; pointsIssued: number };
    export type Point = { x: string; y: number };

    export const getSummary = () => api.get<Summary>("/admin/analytics/summary").then(r => r.data);
    export const getSalesSeries = (range: "7d" | "30d" | "90d" = "30d") =>
    api.get<Point[]>("/admin/analytics/sales-series", { params: { range } }).then(r => r.data);
