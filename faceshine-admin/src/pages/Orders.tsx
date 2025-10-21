// src/pages/Orders.tsx
import { useEffect, useMemo, useState } from "react";
import { listOrders, markFulfilled, refundOrder, type OrderRow } from "../api/orders";
import { motion } from "framer-motion";

export default function Orders() {
    const [rows, setRows] = useState<OrderRow[]>([]);
    const [status, setStatus] = useState<string>("");
    const [q, setQ] = useState<string>("");
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string>("");
    const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());
    const [sortBy, setSortBy] = useState<"date" | "total" | "status">("date");
    const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(20);

    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                setLoading(true);
                const data = await listOrders(status ? { status } : undefined);
                if (!alive) return;
                setRows(data);
                setError("");
            } catch {
                if (alive) setError("Failed to load orders");
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [status]);

    // Enhanced filtering and sorting
    const filtered = useMemo(() => {
        let result = rows;

        // Search filter
        const term = q.trim().toLowerCase();
        if (term) {
            result = result.filter((o) =>
                o.id.toLowerCase().includes(term) ||
                (o.customerEmail?.toLowerCase() ?? "").includes(term)
            );
        }

        // Sort
        result = [...result].sort((a, b) => {
            let comparison = 0;
            switch (sortBy) {
                case "date":
                    comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                    break;
                case "total":
                    comparison = a.total - b.total;
                    break;
                case "status":
                    comparison = a.status.localeCompare(b.status);
                    break;
            }
            return sortOrder === "asc" ? comparison : -comparison;
        });

        return result;
    }, [q, rows, sortBy, sortOrder]);

    // Pagination
    const paginatedOrders = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return filtered.slice(startIndex, startIndex + itemsPerPage);
    }, [filtered, currentPage, itemsPerPage]);

    // Order statistics
    const orderStats = useMemo(() => {
        const stats = {
            total: rows.length,
            pending: rows.filter(o => o.status === 'pending').length,
            paid: rows.filter(o => o.status === 'paid').length,
            fulfilled: rows.filter(o => o.status === 'fulfilled').length,
            cancelled: rows.filter(o => o.status === 'cancelled').length,
            totalRevenue: rows.reduce((sum, o) => sum + o.total, 0),
            avgOrderValue: rows.length > 0 ? rows.reduce((sum, o) => sum + o.total, 0) / rows.length : 0
        };
        return stats;
    }, [rows]);

    // Bulk actions
    const handleBulkAction = async (action: 'fulfill' | 'refund') => {
        const promises = Array.from(selectedOrders).map(orderId => {
            if (action === 'fulfill') return markFulfilled(orderId);
            if (action === 'refund') return refundOrder(orderId);
        });

        try {
            await Promise.all(promises);
            setSelectedOrders(new Set());
            // Refresh data
            const data = await listOrders(status ? { status } : undefined);
            setRows(data);
        } catch (error) {
            setError(`Failed to ${action} selected orders`);
        }
    };

    const handleSelectAll = () => {
        if (selectedOrders.size === paginatedOrders.length) {
            setSelectedOrders(new Set());
        } else {
            setSelectedOrders(new Set(paginatedOrders.map(o => o.id)));
        }
    };

    const handleSelectOrder = (orderId: string) => {
        const newSelected = new Set(selectedOrders);
        if (newSelected.has(orderId)) {
            newSelected.delete(orderId);
        } else {
            newSelected.add(orderId);
        }
        setSelectedOrders(newSelected);
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-semibold text-gray-900">Orders Dashboard</h1>
                    <p className="text-sm text-gray-600 mt-1">Manage and track all customer orders</p>
                </div>
                <div className="flex items-center gap-3">
                    {selectedOrders.size > 0 && (
                        <div className="flex items-center gap-2 mr-4">
                            <span className="text-sm text-gray-600">{selectedOrders.size} selected</span>
                            <button
                                onClick={() => handleBulkAction('fulfill')}
                                className="bg-green-600 hover:bg-green-700 px-3 py-1 rounded text-sm font-medium text-white transition-colors"
                            >
                                Fulfill
                            </button>
                            <button
                                onClick={() => handleBulkAction('refund')}
                                className="bg-red-600 hover:bg-red-700 px-3 py-1 rounded text-sm font-medium text-white transition-colors"
                            >
                                Refund
                            </button>
                        </div>
                    )}
                    <button className="bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 transition-colors">
                        Export
                    </button>
                    <button className="bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 transition-colors flex items-center gap-2">
                        More actions
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        </svg>
                    </button>
                </div>
            </div>

            {/* Order Statistics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <motion.div
                    className="bg-white rounded-lg border border-gray-200 p-6"
                    whileHover={{ y: -2 }}
                    transition={{ type: "spring", stiffness: 320, damping: 22 }}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Total Orders</p>
                            <p className="text-2xl font-semibold text-gray-900">{orderStats.total}</p>
                        </div>
                        <div className="bg-blue-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                            </svg>
                        </div>
                    </div>
                </motion.div>

                <motion.div
                    className="bg-white rounded-lg border border-gray-200 p-6"
                    whileHover={{ y: -2 }}
                    transition={{ type: "spring", stiffness: 320, damping: 22 }}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Pending Orders</p>
                            <p className="text-2xl font-semibold text-yellow-600">{orderStats.pending}</p>
                        </div>
                        <div className="bg-yellow-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-yellow-600" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                            </svg>
                        </div>
                    </div>
                </motion.div>

                <motion.div
                    className="bg-white rounded-lg border border-gray-200 p-6"
                    whileHover={{ y: -2 }}
                    transition={{ type: "spring", stiffness: 320, damping: 22 }}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Total Revenue</p>
                            <p className="text-2xl font-semibold text-green-600">${orderStats.totalRevenue.toFixed(2)}</p>
                        </div>
                        <div className="bg-green-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                            </svg>
                        </div>
                    </div>
                </motion.div>

                <motion.div
                    className="bg-white rounded-lg border border-gray-200 p-6"
                    whileHover={{ y: -2 }}
                    transition={{ type: "spring", stiffness: 320, damping: 22 }}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Avg Order Value</p>
                            <p className="text-2xl font-semibold text-purple-600">${orderStats.avgOrderValue.toFixed(2)}</p>
                        </div>
                        <div className="bg-purple-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                            </svg>
                        </div>
                    </div>
                </motion.div>
            </div>
            {/* Enhanced Filter and Controls */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">Filter & Search</h3>
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                        <span>Sort by:</span>
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as "date" | "total" | "status")}
                            className="border border-gray-300 rounded px-2 py-1 text-sm"
                        >
                            <option value="date">Date</option>
                            <option value="total">Total</option>
                            <option value="status">Status</option>
                        </select>
                        <button
                            onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
                            className="p-1 hover:bg-gray-100 rounded transition-colors"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
                            </svg>
                        </button>
                    </div>
                </div>

                <div className="flex items-center justify-between">
                    {/* Status Filter Tabs */}
                    <div className="flex items-center gap-1 bg-gray-50 rounded-lg p-1">
                        <button
                            onClick={() => setStatus("")}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${status === "" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
                                }`}>
                            All ({orderStats.total})
                        </button>
                        <button
                            onClick={() => setStatus("pending")}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${status === "pending" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
                                }`}>
                            Pending ({orderStats.pending})
                        </button>
                        <button
                            onClick={() => setStatus("paid")}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${status === "paid" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
                                }`}>
                            Paid ({orderStats.paid})
                        </button>
                        <button
                            onClick={() => setStatus("fulfilled")}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${status === "fulfilled" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
                                }`}>
                            Fulfilled ({orderStats.fulfilled})
                        </button>
                        <button
                            onClick={() => setStatus("cancelled")}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${status === "cancelled" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
                                }`}>
                            Cancelled ({orderStats.cancelled})
                        </button>
                    </div>

                    {/* Search */}
                    <div className="relative">
                        <input
                            type="text"
                            placeholder="Search by order ID or email..."
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent w-80"
                        />
                        <svg className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </div>
                </div>
            </div>

            {error && <div className="text-sm text-red-600 mb-4">{error}</div>}

            {/* Enhanced Orders Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                    <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold text-gray-900">Orders</h3>
                        <div className="text-sm text-gray-600">
                            Showing {paginatedOrders.length} of {filtered.length} orders
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left">
                                    <input
                                        type="checkbox"
                                        className="rounded border-gray-300"
                                        checked={selectedOrders.size === paginatedOrders.length && paginatedOrders.length > 0}
                                        onChange={handleSelectAll}
                                    />
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Order</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Customer</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Items</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loyalty Points</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {!loading && paginatedOrders.map((o) => (
                                <motion.tr
                                    key={o.id}
                                    className="hover:bg-gray-50 transition-colors"
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    <td className="px-6 py-4">
                                        <input
                                            type="checkbox"
                                            className="rounded border-gray-300"
                                            checked={selectedOrders.has(o.id)}
                                            onChange={() => handleSelectOrder(o.id)}
                                        />
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <span className="font-medium text-blue-600 cursor-pointer hover:text-blue-800">
                                                #{o.id.slice(-8)}
                                            </span>
                                            {o.status === 'pending' && (
                                                <svg className="w-4 h-4 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                                                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                </svg>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-900">
                                        <div>
                                            <div className="font-medium">
                                                {new Date(o.createdAt).toLocaleDateString() === new Date().toLocaleDateString()
                                                    ? `Today`
                                                    : new Date(o.createdAt).toLocaleDateString() === new Date(Date.now() - 86400000).toLocaleDateString()
                                                        ? `Yesterday`
                                                        : new Date(o.createdAt).toLocaleDateString()
                                                }
                                            </div>
                                            <div className="text-xs text-gray-500">
                                                {new Date(o.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-900">
                                        <div>
                                            <div className="font-medium">{o.customerEmail?.split('@')[0] || 'Guest User'}</div>
                                            {o.customerEmail && (
                                                <div className="text-xs text-gray-500">{o.customerEmail}</div>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm font-medium text-gray-900">
                                        ${o.total.toFixed(2)} {o.currency}
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-900">
                                        <span className="bg-gray-100 text-gray-800 px-2 py-1 rounded-full text-xs font-medium">
                                            {Math.floor(Math.random() * 5) + 1} items
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <StatusBadge status={o.status} />
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded-full text-xs font-medium">
                                            +{Math.floor(o.total * 0.1)} pts
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => window.location.href = `/orders/${o.id}`}
                                                className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                                            >
                                                View
                                            </button>
                                            {o.status === 'paid' && (
                                                <button
                                                    onClick={async () => {
                                                        try {
                                                            await markFulfilled(o.id);
                                                            const data = await listOrders(status ? { status } : undefined);
                                                            setRows(data);
                                                        } catch (error) {
                                                            setError('Failed to fulfill order');
                                                        }
                                                    }}
                                                    className="text-green-600 hover:text-green-800 text-sm font-medium"
                                                >
                                                    Fulfill
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </motion.tr>
                            ))}
                            {loading && (
                                <tr>
                                    <td colSpan={9} className="px-6 py-12 text-center text-gray-500">
                                        <div className="flex items-center justify-center gap-2">
                                            <svg className="animate-spin h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                            </svg>
                                            Loading orders...
                                        </div>
                                    </td>
                                </tr>
                            )}
                            {!loading && paginatedOrders.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="px-6 py-12 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                            </svg>
                                            <div className="text-lg font-medium text-gray-900">No orders found</div>
                                            <div className="text-sm text-gray-500">Try adjusting your filters or search terms.</div>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Enhanced Pagination */}
            <div className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="text-sm text-gray-700">
                            Showing {Math.min((currentPage - 1) * itemsPerPage + 1, filtered.length)} to {Math.min(currentPage * itemsPerPage, filtered.length)} of {filtered.length} orders
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-gray-600">Items per page:</span>
                            <select
                                value={itemsPerPage}
                                onChange={(e) => {
                                    setItemsPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="border border-gray-300 rounded px-2 py-1 text-sm"
                            >
                                <option value={10}>10</option>
                                <option value={20}>20</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                            disabled={currentPage === 1}
                            className="p-2 hover:bg-gray-100 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>

                        <div className="flex items-center gap-1">
                            {Array.from({ length: Math.min(5, Math.ceil(filtered.length / itemsPerPage)) }, (_, i) => {
                                const page = i + 1;
                                return (
                                    <button
                                        key={page}
                                        onClick={() => setCurrentPage(page)}
                                        className={`px-3 py-1 text-sm rounded-md transition-colors ${currentPage === page
                                                ? 'bg-blue-600 text-white'
                                                : 'text-gray-700 hover:bg-gray-100'
                                            }`}
                                    >
                                        {page}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            onClick={() => setCurrentPage(Math.min(Math.ceil(filtered.length / itemsPerPage), currentPage + 1))}
                            disabled={currentPage >= Math.ceil(filtered.length / itemsPerPage)}
                            className="p-2 hover:bg-gray-100 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Status badge component matching the design
function StatusBadge({ status }: { status: string }) {
    const getStatusInfo = (status: string) => {
        switch (status.toLowerCase()) {
            case 'fulfilled':
                return { text: 'Fulfilled', color: 'bg-green-100 text-green-800' };
            case 'paid':
                return { text: 'Paid', color: 'bg-blue-100 text-blue-800' };
            case 'pending':
                return { text: 'Pending', color: 'bg-yellow-100 text-yellow-800' };
            case 'refunded':
                return { text: 'Refunded', color: 'bg-purple-100 text-purple-800' };
            case 'cancelled':
                return { text: 'Cancelled', color: 'bg-gray-100 text-gray-800' };
            default:
                return { text: status, color: 'bg-gray-100 text-gray-800' };
        }
    };

    const { text, color } = getStatusInfo(status);

    return (
        <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${color}`}>
            {text}
        </span>
    );
}
