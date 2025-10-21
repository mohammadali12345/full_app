// src/pages/Users.tsx
import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { listUsers, type AdminUserRow } from "../api/admin";

const nf = new Intl.NumberFormat();

export default function Users() {
    const [rows, setRows] = useState<AdminUserRow[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string>("");
    const [q, setQ] = useState<string>("");
    const [sortBy, setSortBy] = useState<"name" | "email" | "createdAt">("createdAt");
    const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                setLoading(true);
                const data = await listUsers();
                if (!alive) return;
                setRows(data);
                setError("");
            } catch {
                if (alive) setError("Failed to load users");
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, []);

    // Enhanced filtering and sorting
    const filtered = useMemo(() => {
        const term = q.trim().toLowerCase();
        let filtered = rows;

        if (term) {
            filtered = rows.filter((u) => {
                const email = u.email?.toLowerCase() ?? "";
                const name = (u.name ?? "").toLowerCase();
                return email.includes(term) || name.includes(term);
            });
        }

        // Sort the filtered results
        return [...filtered].sort((a, b) => {
            let aVal: string | number;
            let bVal: string | number;

            switch (sortBy) {
                case "name":
                    aVal = a.name ?? "";
                    bVal = b.name ?? "";
                    break;
                case "email":
                    aVal = a.email;
                    bVal = b.email;
                    break;
                case "createdAt":
                    aVal = new Date(a.createdAt).getTime();
                    bVal = new Date(b.createdAt).getTime();
                    break;
                default:
                    return 0;
            }

            if (sortOrder === "asc") {
                return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
            } else {
                return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
            }
        });
    }, [q, rows, sortBy, sortOrder]);

    // Calculate user statistics
    const stats = useMemo(() => {
        const now = new Date();
        const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

        const totalUsers = rows.length;
        const newThisMonth = rows.filter(u => new Date(u.createdAt) >= thisMonth).length;
        const newLastMonth = rows.filter(u => {
            const created = new Date(u.createdAt);
            return created >= lastMonth && created < thisMonth;
        }).length;

        const growthRate = newLastMonth > 0 ? ((newThisMonth - newLastMonth) / newLastMonth) * 100 : 0;

        return {
            totalUsers,
            newThisMonth,
            growthRate,
            activeUsers: totalUsers, // Assuming all users are active for now
        };
    }, [rows]);

    const handleSort = (column: "name" | "email" | "createdAt") => {
        if (sortBy === column) {
            setSortOrder(sortOrder === "asc" ? "desc" : "asc");
        } else {
            setSortBy(column);
            setSortOrder("asc");
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold text-gray-900">Users</h1>
                <div className="flex items-center gap-3">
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

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Total Users</p>
                            <p className="text-2xl font-semibold text-gray-900">
                                {nf.format(stats.totalUsers)}
                            </p>
                        </div>
                        <div className="bg-blue-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                            </svg>
                        </div>
                    </div>
                    <p className="text-sm text-blue-600 mt-2">All registered users</p>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">New This Month</p>
                            <p className="text-2xl font-semibold text-gray-900">
                                {nf.format(stats.newThisMonth)}
                            </p>
                        </div>
                        <div className="bg-green-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                            </svg>
                        </div>
                    </div>
                    <p className={`text-sm mt-2 ${stats.growthRate >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {stats.growthRate >= 0 ? '▲' : '▼'} {Math.abs(stats.growthRate).toFixed(1)}% from last month
                    </p>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Active Users</p>
                            <p className="text-2xl font-semibold text-gray-900">
                                {nf.format(stats.activeUsers)}
                            </p>
                        </div>
                        <div className="bg-purple-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                            </svg>
                        </div>
                    </div>
                    <p className="text-sm text-purple-600 mt-2">Currently active</p>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">User Growth</p>
                            <p className="text-2xl font-semibold text-gray-900">
                                {stats.growthRate >= 0 ? '+' : ''}{stats.growthRate.toFixed(1)}%
                            </p>
                        </div>
                        <div className="bg-orange-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
                            </svg>
                        </div>
                    </div>
                    <p className="text-sm text-orange-600 mt-2">Monthly growth rate</p>
                </div>
            </div>

            {/* Search and Filter Bar */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <input
                        value={q}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setQ(e.target.value)}
                        className="w-64 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        placeholder="Search by email or name..."
                        aria-label="Search users"
                    />
                    <select
                        value={sortBy}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) => setSortBy(e.target.value as "name" | "email" | "createdAt")}
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                        <option value="createdAt">Sort by Date</option>
                        <option value="name">Sort by Name</option>
                        <option value="email">Sort by Email</option>
                    </select>
                    <button
                        onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
                        className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
                    >
                        {sortOrder === "asc" ? "↑" : "↓"} {sortOrder === "asc" ? "Ascending" : "Descending"}
                    </button>
                </div>
                <div className="text-sm text-gray-500">
                    {filtered.length} of {rows.length} users
                </div>
            </div>

            {error && (
                <div className="text-sm text-red-600">
                    {error}
                </div>
            )}

            {/* Enhanced Users Table */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">All Users</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    <button
                                        onClick={() => handleSort("email")}
                                        className="flex items-center gap-1 hover:text-gray-700"
                                    >
                                        Email
                                        {sortBy === "email" && (
                                            <span className="text-blue-600">{sortOrder === "asc" ? "↑" : "↓"}</span>
                                        )}
                                    </button>
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    <button
                                        onClick={() => handleSort("name")}
                                        className="flex items-center gap-1 hover:text-gray-700"
                                    >
                                        Name
                                        {sortBy === "name" && (
                                            <span className="text-blue-600">{sortOrder === "asc" ? "↑" : "↓"}</span>
                                        )}
                                    </button>
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    <button
                                        onClick={() => handleSort("createdAt")}
                                        className="flex items-center gap-1 hover:text-gray-700"
                                    >
                                        Created
                                        {sortBy === "createdAt" && (
                                            <span className="text-blue-600">{sortOrder === "asc" ? "↑" : "↓"}</span>
                                        )}
                                    </button>
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {!loading && filtered.map((u) => (
                                <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="flex items-center">
                                            <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center mr-3">
                                                <span className="text-blue-600 text-sm font-medium">
                                                    {u.email.charAt(0).toUpperCase()}
                                                </span>
                                            </div>
                                            <div>
                                                <div className="text-sm font-medium text-gray-900">{u.email}</div>
                                                <div className="text-xs text-gray-500">ID: {u.id.slice(-8)}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="text-sm text-gray-900">{u.name ?? "—"}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="text-sm text-gray-900">
                                            {new Date(u.createdAt).toLocaleDateString()}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                            {new Date(u.createdAt).toLocaleTimeString()}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                                            Active
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right">
                                        <div className="flex items-center gap-2">
                                            <Link
                                                className="text-blue-600 hover:text-blue-700 font-medium text-sm px-3 py-1 rounded-md hover:bg-blue-50 transition-colors"
                                                to={`/users/${u.id}`}
                                            >
                                                View Details
                                            </Link>
                                            <button className="text-gray-400 hover:text-gray-600 p-1">
                                                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                                    <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                                                </svg>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {loading && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-8 text-center text-gray-500">Loading…</td>
                                </tr>
                            )}
                            {!loading && filtered.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12">
                                        <div className="flex flex-col items-center gap-2 text-center">
                                            <div className="text-lg font-medium text-gray-900">No users found</div>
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