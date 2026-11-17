import { useCallback, useEffect, useState, type FormEvent } from "react";
import { listAppSales, getAppSalesSummary, getAppOrder, downloadAppSalesCsv, type AppOrderRow, type AppSalesSummary } from "../api/appSales";
import { shopifyAdminUrl } from "../config/shop";
import { apiErrorMessage } from "../lib/useAsync";
import { Drawer } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { KpiCard } from "../ui/KpiCard";
import { Avatar, Badge, Button, EmptyState, ErrorState, KeyValue, Mono, PageHeader, SearchInput, Skeleton, type Tone } from "../ui/primitives";
import { Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
import { useToast } from "../ui/toastContext";
import { fmtDate, fmtDateTime, fmtMoney, fmtNumber } from "../ui/format";

function financialTone(s: string | null): Tone {
  switch ((s ?? "").toLowerCase()) {
    case "paid":
      return "success";
    case "pending":
    case "authorized":
      return "warning";
    case "refunded":
    case "voided":
      return "danger";
    case "partially_refunded":
    case "partially_paid":
      return "info";
    default:
      return "neutral";
  }
}
const label = (s: string | null, fallback: string) => (s ? s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : fallback);

export default function AppSales() {
  const toast = useToast();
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
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [sum, list] = await Promise.all([getAppSalesSummary(), listAppSales({ page, limit, q: q || undefined })]);
      setSummary(sum);
      setItems(list.items);
      setTotal(list.total);
      setError("");
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to load app sales"));
    } finally {
      setLoading(false);
    }
  }, [page, limit, q]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = searchInput.trim();
      if (next !== q) {
        setPage(1);
        setQ(next);
      }
    }, 350);
    return () => window.clearTimeout(t);
  }, [searchInput, q]);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  const openDetail = async (row: AppOrderRow) => {
    setDetail(row);
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      setDetail(await getAppOrder(row.id));
    } catch (e) {
      toast({ tone: "error", title: "Could not load the order", detail: apiErrorMessage(e) });
    } finally {
      setDetailLoading(false);
    }
  };

  const doExport = async () => {
    setExporting(true);
    try {
      await downloadAppSalesCsv(q || undefined);
    } catch (e) {
      toast({ tone: "error", title: "Export failed", detail: apiErrorMessage(e) });
    } finally {
      setExporting(false);
    }
  };

  const currency = items[0]?.currency ?? "USD";
  const lines = Array.isArray(detail?.lineItems) ? detail!.lineItems : [];

  return (
    <div>
      <PageHeader
        title="App orders"
        description="Shopify orders placed through the FaceShine app, recorded from Shopify order webhooks. Fulfilment, refunds and edits stay in Shopify."
        actions={
          <Button icon="download" onClick={() => void doExport()} loading={exporting}>
            Export CSV{q ? " (filtered)" : ""}
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Orders" icon="orders" loading={!summary} value={fmtNumber(summary?.totalOrders)} footnote="All time, all statuses" />
        <KpiCard label="Gross order value" icon="store" loading={!summary} value={fmtMoney(summary?.totalRevenue, currency, { compact: true })} footnote="Includes refunded orders" />
        <KpiCard label="Average order" icon="analytics" loading={!summary} value={fmtMoney(summary?.averageOrderValue, currency)} />
        <KpiCard label="Customers" icon="users" loading={!summary} value={fmtNumber(summary?.uniqueCustomers)} footnote="Distinct order emails" />
      </div>

      <TableFrame
        toolbar={
          <form onSubmit={onSearch} className="w-full sm:w-80">
            <SearchInput value={searchInput} onChange={setSearchInput} placeholder="Search order, customer or email" aria-label="Search orders" />
          </form>
        }
        footer={<Pagination page={page} pageSize={limit} total={total} onPage={setPage} label="orders" />}
      >
        <THead>
          <Th>Order</Th>
          <Th>Customer</Th>
          <Th>Payment</Th>
          <Th className="hidden md:table-cell">Fulfilment</Th>
          <Th className="hidden sm:table-cell">Items</Th>
          <Th align="right">Total</Th>
          <Th className="hidden lg:table-cell">Date</Th>
        </THead>
        <tbody>
          {loading && items.length === 0 ? (
            <SkeletonRows cols={7} />
          ) : error ? (
            <TableMessage cols={7}>
              <ErrorState compact message={error} onRetry={() => void load()} />
            </TableMessage>
          ) : items.length === 0 ? (
            <TableMessage cols={7}>
              <EmptyState compact icon="orders" title={q ? "No orders match this search" : "No app orders yet"} description={q ? undefined : "Orders appear here when Shopify reports an order placed from the app."} />
            </TableMessage>
          ) : (
            items.map((o) => (
              <Tr key={o.id} onClick={() => void openDetail(o)}>
                <Td className="font-medium text-ink-900">{o.orderName}</Td>
                <Td>
                  <div className="min-w-0">
                    <div className="truncate text-ink-900">{o.customerName || "—"}</div>
                    <div className="truncate text-[12.5px] text-ink-500">{o.customerEmail || ""}</div>
                  </div>
                </Td>
                <Td><Badge tone={financialTone(o.financialStatus)} dot>{label(o.financialStatus, "Unknown")}</Badge></Td>
                <Td className="hidden md:table-cell">
                  {o.fulfillmentStatus ? <Badge tone="success">{label(o.fulfillmentStatus, "")}</Badge> : <Badge>Unfulfilled</Badge>}
                </Td>
                <Td className="hidden text-ink-600 sm:table-cell">{Array.isArray(o.lineItems) ? o.lineItems.reduce((s, l) => s + (l.quantity || 0), 0) : "—"}</Td>
                <Td align="right" className="font-medium text-ink-900">{fmtMoney(o.total, o.currency)}</Td>
                <Td className="hidden whitespace-nowrap text-ink-500 lg:table-cell" title={fmtDateTime(o.orderDate)}>{fmtDate(o.orderDate)}</Td>
              </Tr>
            ))
          )}
        </tbody>
      </TableFrame>

      <Drawer
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail ? `Order ${detail.orderName}` : "Order"}
        subtitle={detail ? fmtDateTime(detail.orderDate) : undefined}
        footer={
          detail ? (
            <a
              href={shopifyAdminUrl("orders", detail.shopifyOrderId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-sm bg-ink-900 px-3.5 text-[13.5px] font-medium text-white hover:bg-ink-800"
            >
              Open in Shopify <Icon name="external" size={15} />
            </a>
          ) : null
        }
      >
        {detail ? (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Badge tone={financialTone(detail.financialStatus)} dot>{label(detail.financialStatus, "Unknown payment")}</Badge>
              {detail.fulfillmentStatus ? <Badge tone="success">{label(detail.fulfillmentStatus, "")}</Badge> : <Badge>Unfulfilled</Badge>}
            </div>
            <div className="flex items-center gap-3 rounded-md bg-ink-50 p-3.5">
              <Avatar name={detail.customerName} email={detail.customerEmail ?? undefined} size={36} />
              <div className="min-w-0 text-[13px]">
                <div className="truncate font-medium text-ink-900">{detail.customerName || "Customer"}</div>
                <div className="truncate text-ink-500">{detail.customerEmail || "No email on the order"}</div>
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-[13px] font-semibold text-ink-900">Items</h3>
              {detailLoading && lines.length === 0 ? (
                <Skeleton className="h-24" />
              ) : lines.length === 0 ? (
                <p className="text-[13px] text-ink-500">No line items recorded.</p>
              ) : (
                <ul className="divide-y divide-ink-100 rounded-md border border-ink-150">
                  {lines.map((li, i) => (
                    <li key={li.shopifyLineItemId ?? i} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-[13px]">
                      <div className="min-w-0">
                        <div className="font-medium text-ink-900">{li.title}</div>
                        <div className="text-[12px] text-ink-500">
                          Qty {li.quantity}
                          {li.sku ? ` · SKU ${li.sku}` : ""}
                        </div>
                      </div>
                      <span className="shrink-0 tabular text-ink-700">{li.unitPrice ? fmtMoney(Number(li.unitPrice) * li.quantity, detail.currency) : "—"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <KeyValue
              items={[
                { label: "Total", value: <span className="text-[15px]">{fmtMoney(detail.total, detail.currency)}</span> },
                { label: "Currency", value: detail.currency },
                { label: "Shopify order", value: <Mono>{detail.shopifyOrderId.replace("gid://shopify/Order/", "")}</Mono> },
              ]}
            />
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
