import { useEffect, useState } from "react";
import { api } from "../api/client";

interface User {
    id: string;
    email: string;
    name?: string;
    createdAt: string;
    loyaltyPoints: number;
    totalOrders: number;
    totalSpent: number;
    lastOrderDate?: string;
    deviceToken?: string;
}

interface LoyaltyTransaction {
    id: string;
    userId: string;
    points: number;
    reason: string;
    createdAt: string;
    orderId?: string;
}

export default function UserLoyalty() {
    const [users, setUsers] = useState<User[]>([]);
    const [transactions, setTransactions] = useState<LoyaltyTransaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [pointsToAdd, setPointsToAdd] = useState("");
    const [reason, setReason] = useState("");

    useEffect(() => {
        loadUsers();
        loadTransactions();
    }, []);

    const loadUsers = async () => {
        try {
            const response = await api.get("/admin/users");
            setUsers(response.data);
        } catch (error) {
            console.error("Failed to load users:", error);
        }
    };

    const loadTransactions = async () => {
        try {
            const response = await api.get("/admin/loyalty/transactions");
            setTransactions(response.data);
        } catch (error) {
            console.error("Failed to load transactions:", error);
        } finally {
            setLoading(false);
        }
    };

    const addPoints = async () => {
        if (!selectedUser || !pointsToAdd || !reason) return;

        try {
            await api.post("/admin/loyalty/add", {
                userId: selectedUser.id,
                points: parseInt(pointsToAdd),
                reason: reason
            });

            // Refresh data
            await loadUsers();
            await loadTransactions();

            // Reset form
            setPointsToAdd("");
            setReason("");
            setSelectedUser(null);

            alert("Points added successfully!");
        } catch (error) {
            console.error("Failed to add points:", error);
            alert("Failed to add points");
        }
    };

    const sendPushNotification = async (userId: string, message: string) => {
        try {
            await api.post("/admin/push/send", {
                userId,
                message,
                title: "FaceShine Update"
            });
            alert("Push notification sent!");
        } catch (error) {
            console.error("Failed to send notification:", error);
            alert("Failed to send notification");
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-semibold text-gray-900">User Loyalty Management</h1>
                <div className="flex items-center gap-3">
                    <button className="bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 transition-colors">
                        Export
                    </button>
                    <button
                        onClick={() => setSelectedUser(null)}
                        className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors"
                    >
                        Add Points to User
                    </button>
                </div>
            </div>

            {/* Add Points Modal */}
            {selectedUser && (
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Add Points to {selectedUser.email}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Points to Add</label>
                            <input
                                type="number"
                                value={pointsToAdd}
                                onChange={(e) => setPointsToAdd(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                placeholder="Enter points"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Reason</label>
                            <input
                                type="text"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                placeholder="e.g., Bonus, Referral, Manual adjustment"
                            />
                        </div>
                    </div>
                    <div className="flex gap-3 mt-6">
                        <button
                            onClick={addPoints}
                            className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors"
                        >
                            Add Points
                        </button>
                        <button
                            onClick={() => setSelectedUser(null)}
                            className="bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* Users Table */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Users & Loyalty Points</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Loyalty Points</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Orders</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Spent</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Order</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {users.map((user) => (
                                <tr key={user.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div>
                                            <div className="text-sm font-medium text-gray-900">{user.name || user.email}</div>
                                            <div className="text-sm text-gray-500">{user.email}</div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded-full text-sm font-medium">
                                            {user.loyaltyPoints} pts
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{user.totalOrders}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${user.totalSpent.toFixed(2)}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        {user.lastOrderDate ? new Date(user.lastOrderDate).toLocaleDateString() : "Never"}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setSelectedUser(user)}
                                                className="bg-blue-600 hover:bg-blue-700 px-3 py-1 rounded text-xs font-medium text-white transition-colors"
                                            >
                                                Add Points
                                            </button>
                                            <button
                                                onClick={() => sendPushNotification(user.id, "Check out our latest products!")}
                                                className="bg-gray-100 hover:bg-gray-200 px-3 py-1 rounded text-xs font-medium text-gray-700 transition-colors"
                                                disabled={!user.deviceToken}
                                            >
                                                Push
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Recent Transactions */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Recent Loyalty Transactions</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Points</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Reason</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Order ID</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {transactions.slice(0, 20).map((transaction) => (
                                <tr key={transaction.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                        {users.find(u => u.id === transaction.userId)?.email || "Unknown"}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <span className={`px-2 py-1 rounded-full text-sm font-medium ${transaction.points > 0
                                                ? 'bg-green-100 text-green-800'
                                                : 'bg-red-100 text-red-800'
                                            }`}>
                                            {transaction.points > 0 ? '+' : ''}{transaction.points}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{transaction.reason}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{new Date(transaction.createdAt).toLocaleDateString()}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{transaction.orderId || "—"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {loading && <div className="text-center py-8">Loading...</div>}
        </div>
    );
}