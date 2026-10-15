import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getOrder, markFulfilled, refundOrder, type OrderDetail } from "../api/orders";

export default function OrderDetails() {
    const { orderId } = useParams<{ orderId: string }>();
    const [data, setData] = useState<OrderDetail | null>(null);
    const [err, setErr] = useState("");

    const load = useCallback(async () => {
        if (!orderId) return;
        try {
            const d = await getOrder(orderId);
            setData(d);
            setErr("");
        } catch (e) {
            console.error(e);
            setErr("Failed to load order");
        }
    }, [orderId]);

    useEffect(() => { void load(); }, [load]);

    const doFulfill = async () => { if (!orderId) return; await markFulfilled(orderId); await load(); };
    const doRefund = async () => { if (!orderId) return; await refundOrder(orderId); await load(); };

    if (!orderId) return null;

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 break-all">Order {orderId}</h1>
                    <p className="text-sm text-gray-600 mt-1">
                        Order placed through the mobile app and processed by Shopify store
                    </p>
                </div>
                <button
                    type="button"
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                    onClick={() => window.history.back()}
                >
                    Back to Orders
                </button>
            </div>

            {err && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <div className="text-sm text-red-600">{err}</div>
                </div>
            )}

            {data && (
                <>
                    {/* Order Summary */}
                    <div className="bg-white rounded-lg border border-gray-200 p-6">
                        <div className="mb-6">
                            <h3 className="text-lg font-semibold text-gray-900">Order Summary</h3>
                            <p className="text-sm text-gray-500">Order details and status information</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                            <div>
                                <div className="text-sm font-medium text-gray-500">Status</div>
                                <div className="mt-1">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${data.status === 'fulfilled' ? 'bg-green-100 text-green-800' :
                                        data.status === 'paid' ? 'bg-blue-100 text-blue-800' :
                                            data.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                                'bg-gray-100 text-gray-800'
                                        }`}>
                                        {data.status}
                                    </span>
                                </div>
                            </div>

                            <div>
                                <div className="text-sm font-medium text-gray-500">Total Amount</div>
                                <div className="mt-1 text-lg font-semibold text-gray-900">{data.total} {data.currency}</div>
                            </div>

                            <div>
                                <div className="text-sm font-medium text-gray-500">Customer Email</div>
                                <div className="mt-1 text-sm text-gray-900">{data.customerEmail ?? "-"}</div>
                            </div>

                            <div>
                                <div className="text-sm font-medium text-gray-500">Order Date</div>
                                <div className="mt-1 text-sm text-gray-900">{new Date(data.createdAt).toLocaleDateString()}</div>
                            </div>
                        </div>

                        <div className="mt-6 pt-6 border-t border-gray-200">
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                                <button
                                    type="button"
                                    className="min-h-[44px] px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
                                    onClick={doFulfill}
                                >
                                    Mark Fulfilled
                                </button>
                                <button
                                    type="button"
                                    className="min-h-[44px] px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                                    onClick={doRefund}
                                >
                                    Process Refund
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Order Items */}
                    <div className="bg-white rounded-lg border border-gray-200 p-6">
                        <div className="mb-6">
                            <h3 className="text-lg font-semibold text-gray-900">Order Items</h3>
                            <p className="text-sm text-gray-500">Products included in this order</p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[480px]">
                                <thead className="bg-gray-50 border-b border-gray-200">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Product</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Quantity</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Price</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {data.items.map(i => (
                                        <tr key={i.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <div className="text-sm font-medium text-gray-900">{i.title}</div>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-center">
                                                <div className="text-sm text-gray-900">{i.quantity}</div>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right">
                                                <div className="text-sm font-medium text-gray-900">{i.price}</div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
