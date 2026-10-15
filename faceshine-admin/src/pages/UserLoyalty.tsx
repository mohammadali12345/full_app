import { useEffect, useState } from "react";
import { api } from "../api/client";

interface User {
    id: string;
    email: string;
    name?: string;
    totalPoints: number;
    totalEarned: number;
    totalSpent: number;
    lastActivity: string;
    orderCount: number;
}

export default function UserLoyalty() {
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string>("");

    useEffect(() => {
        loadUsers();
    }, []);

    const loadUsers = async () => {
        try {
            setLoading(true);
            const response = await api.get("/admin/loyalty/users");
            setUsers(response.data);
            setError("");
        } catch (error) {
            console.error("Failed to load users:", error);
            setError("Failed to load loyalty users");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-start">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">User Loyalty Management</h1>
                    <p className="text-sm text-gray-600 mt-1">
                        Loyalty points earned from orders placed through the app. Points are awarded automatically when orders are paid.
                    </p>
                </div>
            </div>

            {error && <div className="text-sm text-red-600">{error}</div>}

            {/* Users Table */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Users & Loyalty Points</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px]">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Current Balance</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Earned</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Spent</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Orders</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Activity</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {!loading && users.map((user) => (
                                <tr key={user.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div>
                                            <div className="text-sm font-medium text-gray-900">{user.name || user.email}</div>
                                            <div className="text-sm text-gray-500">{user.email}</div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded-full text-sm font-medium">
                                            {user.totalPoints} pts
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-green-600">+{user.totalEarned}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600">-{user.totalSpent}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{user.orderCount}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        {new Date(user.lastActivity).toLocaleDateString()}
                                    </td>
                                </tr>
                            ))}
                            {loading && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                                        Loading...
                                    </td>
                                </tr>
                            )}
                            {!loading && users.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center">
                                        <div className="flex flex-col items-center gap-2 text-center">
                                            <div className="text-lg font-medium text-gray-900">No users found</div>
                                            <div className="text-sm text-gray-500">No loyalty users available.</div>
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