import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getProduct, createProduct, updateProduct, type ProductPayload } from "../api/products";

export default function ProductEdit() {
    const { productId } = useParams<{ productId: string }>();
    const nav = useNavigate();
    const [form, setForm] = useState<ProductPayload>({
        title: "",
        price: 0,
        description: "",
        sku: "",
        inventory: 0,
        tags: [],
    });
    const [err, setErr] = useState("");

    useEffect(() => {
        (async () => {
            if (!productId || productId === "new") return;
            try {
                const data = await getProduct(productId);
                setForm({
                    title: data.title,
                    price: data.price,
                    description: data.description ?? "",
                    sku: data.sku ?? "",
                    inventory: data.inventory ?? 0,
                    tags: [],
                });
            } catch (e) {
                // handle silently but keep block non-empty for eslint
                console.error("getProduct failed", e);
            }
        })();
    }, [productId]);

    const save = async () => {
        try {
            if (!productId || productId === "new") await createProduct(form);
            else await updateProduct(productId, form);
            nav("/products", { replace: true });
        } catch (e) {
            console.error("save failed", e);
            setErr("Save failed");
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">
                    {productId === "new" ? "New Product" : "Edit Product"}
                </h1>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                    <button
                        type="button"
                        className="min-h-[44px] px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                        onClick={() => nav(-1)}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="min-h-[44px] px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                        onClick={save}
                    >
                        Save Product
                    </button>
                </div>
            </div>

            {err && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <div className="text-sm text-red-600">{err}</div>
                </div>
            )}

            {/* Product Form */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="mb-6">
                    <h3 className="text-lg font-semibold text-gray-900">Product Information</h3>
                    <p className="text-sm text-gray-500">Enter the details for this product</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Product Title</label>
                            <input
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                value={form.title}
                                onChange={e => setForm({ ...form, title: e.target.value })}
                                placeholder="Enter product title"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Price</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <span className="text-gray-500 sm:text-sm">$</span>
                                </div>
                                <input
                                    type="number"
                                    step="0.01"
                                    className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                    value={form.price}
                                    onChange={e => setForm({ ...form, price: Number(e.target.value) })}
                                    placeholder="0.00"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">SKU</label>
                            <input
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                value={form.sku}
                                onChange={e => setForm({ ...form, sku: e.target.value })}
                                placeholder="Enter SKU"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Inventory Quantity</label>
                            <input
                                type="number"
                                min="0"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                value={form.inventory}
                                onChange={e => setForm({ ...form, inventory: Number(e.target.value) })}
                                placeholder="0"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                        <textarea
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            rows={8}
                            value={form.description}
                            onChange={e => setForm({ ...form, description: e.target.value })}
                            placeholder="Enter product description..."
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
