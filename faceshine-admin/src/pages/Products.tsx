import { useCallback, useEffect, useState } from "react";
import { listProducts, syncShopify, type ProductRow } from "../api/products";
import { motion } from "framer-motion";

export default function Products() {
    const [rows, setRows] = useState<ProductRow[]>([]);
    const [q, setQ] = useState("");
    const [err, setErr] = useState("");
    const [loading, setLoading] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [lastSync, setLastSync] = useState<string>("");

    const load = useCallback(async () => {
        try {
            setLoading(true);
            const data = await listProducts(q ? { search: q } : undefined);
            setRows(data);
            setErr("");
        } catch (e) {
            console.error(e);
            setErr("Failed to load products");
        } finally {
            setLoading(false);
        }
    }, [q]);

    useEffect(() => { void load(); }, [load]);

    const onSearch = async (e: React.FormEvent) => {
        e.preventDefault();
        await load();
    };

    const onSync = async () => {
        setSyncing(true);
        try {
            await syncShopify();
            setLastSync(new Date().toLocaleString());
            await load();
        } catch (error) {
            setErr("Failed to sync with Shopify");
        } finally {
            setSyncing(false);
        }
    };

    // Simple product stats for overview
    const productStats = {
        total: rows.length,
        active: rows.filter(p => p.status === 'active').length,
        outOfStock: rows.filter(p => (p.inventory || 0) === 0).length,
        lowStock: rows.filter(p => (p.inventory || 0) > 0 && (p.inventory || 0) <= 10).length,
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">Products</h1>
                    <p className="text-sm text-gray-600 mt-1">
                        View products from your Shopify store (read-only). Products are managed in Shopify Admin.
                        This view helps you see what products are available in the mobile app.
                    </p>
                </div>
                <div className="flex items-stretch sm:items-center gap-3 w-full sm:w-auto">
                    <button
                        type="button"
                        className={`w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-lg font-medium transition-colors ${syncing
                            ? 'bg-gray-400 text-white cursor-not-allowed'
                            : 'bg-blue-600 text-white hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2'
                            }`}
                        onClick={onSync}
                        disabled={syncing}
                    >
                        {syncing ? (
                            <div className="flex items-center gap-2">
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                Syncing...
                            </div>
                        ) : (
                            'Sync from Shopify'
                        )}
                    </button>
                </div>
            </div>

            {/* Sync Status */}
            {lastSync && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                        <span className="text-sm text-green-800">
                            Last synced: {lastSync}
                        </span>
                    </div>
                </div>
            )}

            {err && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <div className="text-sm text-red-800">{err}</div>
                </div>
            )}

            {/* Product Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-lg border border-gray-200 p-6"
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Total Products</p>
                            <p className="text-2xl font-semibold text-gray-900">{productStats.total}</p>
                        </div>
                        <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                            <span className="text-blue-600 text-lg">📦</span>
                        </div>
                    </div>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="bg-white rounded-lg border border-gray-200 p-6"
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Active Products</p>
                            <p className="text-2xl font-semibold text-gray-900">{productStats.active}</p>
                        </div>
                        <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                            <span className="text-green-600 text-lg">✅</span>
                        </div>
                    </div>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="bg-white rounded-lg border border-gray-200 p-6"
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Out of Stock</p>
                            <p className="text-2xl font-semibold text-gray-900">{productStats.outOfStock}</p>
                        </div>
                        <div className="w-8 h-8 bg-red-100 rounded-lg flex items-center justify-center">
                            <span className="text-red-600 text-lg">⚠️</span>
                        </div>
                    </div>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="bg-white rounded-lg border border-gray-200 p-6"
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Low Stock</p>
                            <p className="text-2xl font-semibold text-gray-900">{productStats.lowStock}</p>
                        </div>
                        <div className="w-8 h-8 bg-yellow-100 rounded-lg flex items-center justify-center">
                            <span className="text-yellow-600 text-lg">📉</span>
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* Search */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
                <form onSubmit={onSearch} className="flex flex-col sm:flex-row gap-3">
                    <input
                        className="flex-1 min-h-[44px] px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="Search products by name..."
                        value={q}
                        onChange={e => setQ(e.target.value)}
                    />
                    <button
                        type="submit"
                        className="min-h-[44px] px-6 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
                    >
                        Search
                    </button>
                </form>
            </div>

            {/* Products List */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Products from Shopify Store</h3>
                    <p className="text-sm text-gray-600 mt-1">
                        Read-only view of products synced from your Shopify store. To manage products, use Shopify Admin.
                    </p>
                </div>

                {loading ? (
                    <div className="p-12 text-center">
                        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                        <p className="text-gray-600">Loading products...</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px]">
                            <thead className="bg-gray-50 border-b border-gray-200">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Product</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Inventory</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">SKU</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {rows.map(p => (
                                    <motion.tr
                                        key={p.id}
                                        className="hover:bg-gray-50"
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        transition={{ duration: 0.2 }}
                                    >
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm font-medium text-gray-900">{p.title}</div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm text-gray-900">${p.price.toFixed(2)}</div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm text-gray-900">
                                                {p.inventory !== undefined ? (
                                                    p.inventory === 0 ? (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                                            Out of Stock
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                                            In Stock
                                                        </span>
                                                    )
                                                ) : (
                                                    <span className="text-gray-400">-</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${p.status === 'active' ? 'bg-green-100 text-green-800' :
                                                p.status === 'draft' ? 'bg-yellow-100 text-yellow-800' :
                                                    'bg-gray-100 text-gray-800'
                                                }`}>
                                                {p.status ?? "Unknown"}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm text-gray-500">{p.sku || "-"}</div>
                                        </td>
                                    </motion.tr>
                                ))}
                                {rows.length === 0 && (
                                    <tr>
                                        <td colSpan={5} className="px-6 py-12">
                                            <div className="flex flex-col items-center gap-3 text-center">
                                                <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center">
                                                    <span className="text-gray-400 text-xl">📦</span>
                                                </div>
                                                <div>
                                                    <div className="text-lg font-medium text-gray-900">No products found</div>
                                                    <div className="text-sm text-gray-500 mt-1">
                                                        {q ? 'Try adjusting your search terms' : 'Sync with Shopify to load your products'}
                                                    </div>
                                                </div>
                                                {!q && (
                                                    <button
                                                        onClick={onSync}
                                                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                                                    >
                                                        Sync Products
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Info Box */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                    <div className="w-5 h-5 text-blue-600 mt-0.5">ℹ️</div>
                    <div>
                        <h4 className="text-sm font-medium text-blue-900">Store-Connected Products</h4>
                        <p className="text-sm text-blue-800 mt-1">
                            Products are managed in your Shopify store. This admin panel shows what products are available
                            in the mobile app. To add, edit, or remove products, use Shopify Admin. The app automatically
                            syncs with your store.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
