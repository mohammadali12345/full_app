import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import api from "../api/client";

interface WishlistItem {
    id: string;
    productGid: string;
    title: string;
    imageUrl?: string;
    price?: string;
    addedAt: string;
    user: {
        id: string;
        email: string;
        name?: string;
    };
}

export default function Wishlist() {
    const [items, setItems] = useState<WishlistItem[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string>("");
    const [q, setQ] = useState<string>("");

    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                setLoading(true);
                const response = await api.get<{ wishlist: WishlistItem[] }>("/admin/wishlist");
                if (!alive) return;
                setItems(response.data.wishlist);
                setError("");
            } catch {
                if (alive) setError("Failed to load wishlist items");
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, []);

    // Client-side search
    const filtered = useMemo(() => {
        const term = q.trim().toLowerCase();
        if (!term) return items;
        return items.filter((item) =>
            item.title.toLowerCase().includes(term) ||
            item.user.email.toLowerCase().includes(term) ||
            (item.user.name?.toLowerCase() ?? "").includes(term)
        );
    }, [q, items]);

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">Wishlist Management</h1>
                    <p className="text-sm text-gray-600 mt-1">
                        Products saved to wishlist by app users. This is an app-specific feature.
                    </p>
                </div>
            </div>

            {/* Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <input
                    value={q}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setQ(e.target.value)}
                    className="w-full sm:max-w-md min-h-[44px] px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Search by product or user..."
                    aria-label="Search wishlist"
                />
            </div>

            {error && <div className="text-sm text-red-600">{error}</div>}

            {/* Table */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">All Wishlist Items</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px]">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Product</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Added</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {!loading &&
                                filtered.map((item) => (
                                    <tr key={item.id} className="hover:bg-gray-50">
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                {item.imageUrl && (
                                                    <img
                                                        src={item.imageUrl}
                                                        alt={item.title}
                                                        className="w-12 h-12 object-cover rounded-lg"
                                                    />
                                                )}
                                                <div>
                                                    <div className="text-sm font-medium text-gray-900">{item.title}</div>
                                                    <div className="text-xs text-gray-500 font-mono">
                                                        {item.productGid.split('/').pop()}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div>
                                                <div className="text-sm font-medium text-gray-900">{item.user.name || 'No name'}</div>
                                                <div className="text-xs text-gray-500">{item.user.email}</div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {item.price ? (
                                                <span className="text-sm font-medium text-gray-900">${item.price}</span>
                                            ) : (
                                                <span className="text-sm text-gray-400">-</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {formatDate(item.addedAt)}
                                        </td>
                                    </tr>
                                ))}
                            {loading && (
                                <tr>
                                    <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                                        Loading…
                                    </td>
                                </tr>
                            )}
                            {!loading && filtered.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="px-6 py-12">
                                        <div className="flex flex-col items-center gap-2 text-center">
                                            <div className="text-lg font-medium text-gray-900">No wishlist items found</div>
                                            <div className="text-sm text-gray-500">Try another search term.</div>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
