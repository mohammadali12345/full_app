// src/pages/Analytics.tsx
import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { getSummary, getSalesSeries, type Summary, type Point } from "../api/analytics";
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from "recharts";

type Range = "7d" | "30d" | "90d";
const asRange = (v: string): Range => (v === "7d" || v === "30d" || v === "90d" ? v : "30d");

const nf = new Intl.NumberFormat(); // general number formatting

export default function Analytics() {
    const [sum, setSum] = useState<Summary | null>(null);
    const [series, setSeries] = useState<Point[]>([]);
    const [range, setRange] = useState<Range>("30d");
    const [loading, setLoading] = useState<boolean>(true);
    const [err, setErr] = useState<string>("");

    // summary KPIs
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const s = await getSummary();
                if (!alive) return;
                setSum(s);
                setErr("");
            } catch {
                if (alive) setErr("Failed to load summary");
            }
        })();
        return () => { alive = false; };
    }, []);

    // sales series for selected range
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                setLoading(true);
                const pts = await getSalesSeries(range);
                if (!alive) return;
                setSeries(pts);
                setErr("");
            } catch {
                if (alive) setErr("Failed to load sales series");
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => { alive = false; };
    }, [range]);

    // 7-point moving average (client-side insight)
    const ma7 = useMemo(() => movingAverage(series, 7), [series]);

    // simple deltas for insight badges
    const insight = useMemo(() => {
        if (series.length < 2) return null;
        const first = series[0].y;
        const last = series[series.length - 1].y;
        const change = last - first;
        const pct = first !== 0 ? (change / first) * 100 : 0;
        return { change, pct: Math.round(pct * 10) / 10 };
    }, [series]);

    const exportCsv = () => {
        const rows = [["x", "y"]];
        for (const p of series) rows.push([String(p.x), String(p.y)]);
        const csv = rows.map((r) => r.join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `sales_${range}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold text-gray-900">Analytics</h1>
                <div className="flex items-center gap-3">
                    <select
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        value={range}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) => setRange(asRange(e.target.value))}
                    >
                        <option value="7d">Last 7 days</option>
                        <option value="30d">Last 30 days</option>
                        <option value="90d">Last 90 days</option>
                    </select>
                    <button
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                        onClick={exportCsv}
                    >
                        Export CSV
                    </button>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center">
                        <div className="flex-shrink-0">
                            <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                                </svg>
                            </div>
                        </div>
                        <div className="ml-4">
                            <p className="text-sm font-medium text-gray-500">Total Users</p>
                            <p className="text-2xl font-semibold text-gray-900">{nf.format(sum?.users ?? 0)}</p>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center">
                        <div className="flex-shrink-0">
                            <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                                <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                                </svg>
                            </div>
                        </div>
                        <div className="ml-4">
                            <p className="text-sm font-medium text-gray-500">Total Orders</p>
                            <p className="text-2xl font-semibold text-gray-900">{nf.format(sum?.orders ?? 0)}</p>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center">
                        <div className="flex-shrink-0">
                            <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center">
                                <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                                </svg>
                            </div>
                        </div>
                        <div className="ml-4">
                            <p className="text-sm font-medium text-gray-500">Total Sales</p>
                            <p className="text-2xl font-semibold text-gray-900">${nf.format(sum?.sales ?? 0)}</p>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center">
                        <div className="flex-shrink-0">
                            <div className="w-8 h-8 bg-yellow-100 rounded-lg flex items-center justify-center">
                                <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                                </svg>
                            </div>
                        </div>
                        <div className="ml-4">
                            <p className="text-sm font-medium text-gray-500">Points Issued</p>
                            <p className="text-2xl font-semibold text-gray-900">{nf.format(sum?.pointsIssued ?? 0)}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Sales Chart */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-semibold text-gray-900">Sales Over Time</h3>
                    {insight && (
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${insight.change >= 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                            }`}>
                            {insight.change >= 0 ? "↗" : "↘"} {Math.abs(insight.pct)}%
                        </span>
                    )}
                </div>

                <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={series}>
                            <defs>
                                <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="rgb(59, 130, 246)" stopOpacity={0.3} />
                                    <stop offset="100%" stopColor="rgb(59, 130, 246)" stopOpacity={0.05} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                            <XAxis
                                dataKey="x"
                                tickMargin={8}
                                tick={{ fontSize: 12, fill: '#6b7280' }}
                            />
                            <YAxis
                                tickMargin={8}
                                tick={{ fontSize: 12, fill: '#6b7280' }}
                            />
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: 'white',
                                    border: '1px solid #e5e7eb',
                                    borderRadius: '8px',
                                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                                }}
                            />
                            <Area
                                type="monotone"
                                dataKey="y"
                                stroke="rgb(59, 130, 246)"
                                fill="url(#salesFill)"
                                strokeWidth={2}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>

                {/* Moving Average */}
                {ma7.length > 0 && (
                    <div className="mt-6 pt-6 border-t border-gray-200">
                        <h4 className="text-sm font-medium text-gray-900 mb-4">7-Day Moving Average</h4>
                        <div className="h-20">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={ma7}>
                                    <XAxis dataKey="x" hide />
                                    <YAxis hide />
                                    <Tooltip />
                                    <Line
                                        type="monotone"
                                        dataKey="y"
                                        stroke="rgb(34, 197, 94)"
                                        strokeWidth={2}
                                        dot={false}
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                )}

                {loading && <div className="text-sm text-gray-500 mt-4">Loading…</div>}
                {err && !loading && <div className="text-sm text-red-600 mt-4">{err}</div>}
                {!loading && series.length === 0 && <div className="text-sm text-gray-500 mt-4">No sales data in this range.</div>}
            </div>
        </div>
    );
}

/* ---------------- helpers & small components ---------------- */

function Stat({ label, value }: { label: string; value: string | number }) {
    return (
        <div className="card text-center rounded-[1.25rem]">
            <div className="text-2xl font-semibold">{value}</div>
            <div className="muted text-sm">{label}</div>
        </div>
    );
}

// 7-point moving average (simple)
function movingAverage(data: Point[], windowSize: number): Point[] {
    if (windowSize <= 1 || data.length < windowSize) return [];
    const out: Point[] = [];
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
        sum += data[i].y;
        if (i >= windowSize) sum -= data[i - windowSize].y;
        if (i >= windowSize - 1) {
            out.push({ x: data[i].x, y: Number((sum / windowSize).toFixed(2)) });
        }
    }
    return out;
}
