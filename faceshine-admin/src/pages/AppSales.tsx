import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  listAppSales,
  getAppSalesSummary,
  getAppOrder,
  downloadAppSalesCsv,
  type AppOrderRow,
  type AppSalesSummary,
} from "../api/appSales";
import DataTableScroll from "../components/DataTableScroll";

const money = (n: number, currency: string) =>
  new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD" }).format(n);

export default function AppSales() {
  const [summary, setSummary] = useState<AppSalesSummary | null>(null);
  const [items, setItems] = useState<AppOrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [q, setQ] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<AppOrderRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [sum, list] = await Promise.all([
        getAppSalesSummary(),
        listAppSales({ page, limit, q: q || undefined }),
      ]);
      setSummary(sum);
      setItems(list.items);
      setTotal(list.total);
      setError("");
    } catch {
      setError("Failed to load app sales");
    } finally {
      setLoading(false);
    }
  }, [page, limit, q]);

  useEffect(() => {
    void load();
  }, [load]);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const row = await getAppOrder(id);
      setDetail(row);
    } catch {
      setError("Failed to load order detail");
    } finally {
      setDetailLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">App Sales</h1>
          <p className="text-sm text-gray-500 mt-1">
            Orders from mobile app checkout only (<code className="text-xs">_faceshine_source=mobile_app</code>).
            Browser cart fallback is not included.
          </p>
        </div>
        <button
          type="button"
          className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
          onClick={() => downloadAppSalesCsv(q || undefined)}
        >
          Export CSV
        </button>
      </div>

      {error ? (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
      ) : null}

      {summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Stat label="Total app orders" value={String(summary.totalOrders)} />
          <Stat
            label="Total app revenue"
            value={money(summary.totalRevenue, "USD")}
          />
          <Stat label="Unique app customers" value={String(summary.uniqueCustomers)} />
          <Stat
            label="Average order value"
            value={money(summary.averageOrderValue, "USD")}
          />
        </div>
      ) : null}

      <form onSubmit={onSearch} className="flex flex-col sm:flex-row gap-3">
        <input
          className="flex-1 min-h-[44px] px-3 py-2 border border-gray-300 rounded-lg"
          placeholder="Search order #, customer, email…"
          value={searchInput}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setSearchInput(e.target.value)}
        />
        <button
          type="submit"
          className="min-h-[44px] px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium"
        >
          Search
        </button>
      </form>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <DataTableScroll>
          <table className="w-full min-w-[880px] text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Total</th>
                <th className="px-4 py-3 font-medium">Payment</th>
                <th className="px-4 py-3 font-medium">Fulfillment</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                    No app sales yet (tracking starts after backend deploy with cart source marker).
                  </td>
                </tr>
              ) : (
                items.map((o) => (
                  <tr key={o.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{o.orderName}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {new Date(o.orderDate).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">{o.customerName || "—"}</td>
                    <td className="px-4 py-3 text-gray-700">{o.customerEmail || "—"}</td>
                    <td className="px-4 py-3 font-medium">
                      {money(o.total, o.currency)}
                    </td>
                    <td className="px-4 py-3 capitalize">{o.financialStatus || "—"}</td>
                    <td className="px-4 py-3 capitalize">{o.fulfillmentStatus || "—"}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        className="text-blue-600 hover:underline min-h-[44px] py-2"
                        onClick={() => void openDetail(o.id)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </DataTableScroll>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-4 py-3 border-t border-gray-100 text-sm">
          <span className="text-gray-600">
            Page {page} of {totalPages} ({total} orders)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 border rounded disabled:opacity-40"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 border rounded disabled:opacity-40"
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {(detail || detailLoading) && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
          role="presentation"
          onClick={() => !detailLoading && setDetail(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-sales-order-detail-title"
            className="bg-white rounded-t-xl sm:rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading || !detail ? (
              <p className="text-gray-500">Loading order…</p>
            ) : (
              <>
                <div className="flex justify-between items-start gap-3 mb-4">
                  <h2 id="app-sales-order-detail-title" className="text-lg font-semibold min-w-0">
                    Order {detail.orderName}
                  </h2>
                  <button
                    type="button"
                    className="shrink-0 min-h-[44px] min-w-[44px] px-3 text-gray-500 hover:text-gray-800 rounded-lg hover:bg-gray-100"
                    onClick={() => setDetail(null)}
                  >
                    Close
                  </button>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm mb-4">
                  <dt className="text-gray-500">Date</dt>
                  <dd>{new Date(detail.orderDate).toLocaleString()}</dd>
                  <dt className="text-gray-500">Customer</dt>
                  <dd>{detail.customerName || "—"}</dd>
                  <dt className="text-gray-500">Email</dt>
                  <dd>{detail.customerEmail || "—"}</dd>
                  <dt className="text-gray-500">Total</dt>
                  <dd className="font-semibold">{money(detail.total, detail.currency)}</dd>
                  <dt className="text-gray-500">Payment</dt>
                  <dd className="capitalize">{detail.financialStatus || "—"}</dd>
                  <dt className="text-gray-500">Fulfillment</dt>
                  <dd className="capitalize">{detail.fulfillmentStatus || "—"}</dd>
                </dl>
                <h3 className="text-sm font-semibold text-gray-800 mb-2">Line items</h3>
                <ul className="space-y-2 text-sm">
                  {Array.isArray(detail.lineItems) && detail.lineItems.length > 0 ? (
                    detail.lineItems.map((li, idx) => (
                      <li key={idx} className="border border-gray-100 rounded p-2">
                        <p className="font-medium text-gray-900">{li.title}</p>
                        <p className="text-gray-600">
                          Qty {li.quantity}
                          {li.unitPrice ? ` · ${li.unitPrice} ${detail.currency}` : ""}
                        </p>
                      </li>
                    ))
                  ) : (
                    <li className="text-gray-500">No line items stored</li>
                  )}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="text-xl font-bold text-gray-900">{value}</p>
    </div>
  );
}
