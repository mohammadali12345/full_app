import { useCallback, useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { listAppSales, getAppSalesSummary, getAppOrder, downloadAppSalesCsv, type AppOrderRow, type AppSalesSummary } from "../api/appSales";
import { shopifyAdminUrl } from "../config/shop";
import { apiErrorMessage } from "../lib/useAsync";
import { Drawer } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { CountUp } from "../ui/CountUp";
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Mono, PageHeader, SearchInput, Skeleton, Stat, type Tone } from "../ui/primitives";
import { MobileList, MobileRow, MobileSkeleton, Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
import { useToast } from "../ui/toastContext";
import { cx } from "../ui/cx";
import { SPRING } from "../ui/motion";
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
const itemCount = (o: AppOrderRow) => (Array.isArray(o.lineItems) ? o.lineItems.reduce((s, l) => s + (l.quantity || 0), 0) : null);

/** Payment filters map to the backend's exact `financialStatus` match (Shopify values). */
const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "All" },
  { value: "paid", label: "Paid" },
  { value: "pending", label: "Pending" },
  { value: "partially_refunded", label: "Part refunded" },
  { value: "refunded", label: "Refunded" },
];

function StatusFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Payment status" className="-mx-1 flex gap-1 overflow-x-auto px-1 scrollbar-thin [mask-image:linear-gradient(90deg,#000_82%,transparent)] md:[mask-image:none]">
      {STATUS_FILTERS.map((f) => {
        const active = f.value === value;
        return (
          <button
            key={f.value || "all"}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(f.value)}
            className={cx(
              "relative h-8 shrink-0 rounded-full px-3 text-sm font-medium transition-colors",
              active ? "text-on-inverse" : "text-fg-muted hover:bg-hover hover:text-fg"
            )}
          >
            {active ? <motion.span layoutId="status-chip" transition={SPRING.indicator} className="absolute inset-0 rounded-full bg-inverse" aria-hidden /> : null}
            <span className="relative">{f.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function PaymentBadge({ s }: { s: string | null }) {
  return (
    <Badge tone={financialTone(s)} dot>
      {label(s, "Unknown")}
    </Badge>
  );
}
function FulfilmentBadge({ s }: { s: string | null }) {
  return s ? <Badge tone="success">{label(s, "")}</Badge> : <Badge>Unfulfilled</Badge>;
}

export default function AppSales() {
  const toast = useToast();
  const [summary, setSummary] = useState<AppSalesSummary | null>(null);
  const [items, setItems] = useState<AppOrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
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
      const [sum, list] = await Promise.all([
        getAppSalesSummary(),
        listAppSales({ page, limit, q: q || undefined, financialStatus: status || undefined }),
      ]);
      setSummary(sum);
      setItems(list.items);
      setTotal(list.total);
      setError("");
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to load app sales"));
    } finally {
      setLoading(false);
    }
  }, [page, limit, q, status]);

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

  const onStatus = (v: string) => {
    setPage(1);
    setStatus(v);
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
  const filtered = Boolean(q || status);
  const showSkeleton = loading && items.length === 0;

  return (
    <div>
      <PageHeader
        eyebrow="Commerce · Shopify webhooks"
        title="App orders"
        description="Shopify orders placed through the FaceShine app. Fulfilment, refunds and edits stay in Shopify."
        actions={
          <Button
            icon="download"
            onClick={() => void doExport()}
            loading={exporting}
            title={status ? "The export follows the search but includes every payment status." : undefined}
          >
            Export CSV{q ? " (search)" : ""}
          </Button>
        }
      />

      {/* Summary: one lit strip with hairline dividers instead of four boxes. */}
      <Card lit hero padded={false} className="mb-5">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {[
            { k: "Orders", v: summary?.totalOrders, f: fmtNumber, hint: "All time, all statuses" },
            { k: "Gross order value", v: summary?.totalRevenue, f: (n: number) => fmtMoney(n, currency, { compact: true }), hint: "Includes refunds" },
            { k: "Average order", v: summary?.averageOrderValue, f: (n: number) => fmtMoney(n, currency), hint: "Gross value ÷ orders" },
            { k: "Customers", v: summary?.uniqueCustomers, f: fmtNumber, hint: "Distinct order emails" },
          ].map((s, i) => (
            <div
              key={s.k}
              className={cx(
                "border-line-soft p-4 sm:p-5",
                i % 2 === 1 && "border-l",
                i >= 2 && "border-t lg:border-t-0",
                i === 2 && "lg:border-l"
              )}
            >
              {summary && s.v != null ? (
                <Stat label={s.k} value={<CountUp value={s.v} format={s.f} />} hint={s.hint} />
              ) : (
                <div>
                  <div className="label-caps text-fg-subtle">{s.k}</div>
                  <Skeleton className="mt-2.5 h-7 w-24" />
                  <Skeleton className="mt-2.5 h-3 w-28" />
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      <TableFrame
        toolbar={
          <div className="flex w-full flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <form onSubmit={onSearch} className="w-full md:w-80">
              <SearchInput value={searchInput} onChange={setSearchInput} placeholder="Order, customer or email" aria-label="Search orders" />
            </form>
            <StatusFilter value={status} onChange={onStatus} />
          </div>
        }
        footer={<Pagination page={page} pageSize={limit} total={total} onPage={setPage} label="orders" />}
        mobile={
          showSkeleton ? (
            <MobileSkeleton />
          ) : error ? (
            <ErrorState compact message={error} onRetry={() => void load()} />
          ) : items.length === 0 ? (
            <EmptyState
              compact
              icon="orders"
              title={filtered ? "No orders match" : "No app orders yet"}
              description={filtered ? "Try another search or payment status." : "Orders appear here when Shopify reports an order placed from the app."}
            />
          ) : (
            <MobileList label="App orders">
              {items.map((o) => (
                <MobileRow
                  key={o.id}
                  onClick={() => void openDetail(o)}
                  title={
                    <span>
                      <span className="num">{o.orderName}</span>
                      <span className="font-normal text-fg-subtle"> · {o.customerName || o.customerEmail || "Customer"}</span>
                    </span>
                  }
                  figure={fmtMoney(o.total, o.currency)}
                  subtitle={
                    <span className="num">
                      {fmtDate(o.orderDate)}
                      {itemCount(o) != null ? <span className="font-sans"> · {itemCount(o)} item{itemCount(o) === 1 ? "" : "s"}</span> : null}
                    </span>
                  }
                  meta={
                    <>
                      <PaymentBadge s={o.financialStatus} />
                      <FulfilmentBadge s={o.fulfillmentStatus} />
                    </>
                  }
                />
              ))}
            </MobileList>
          )
        }
      >
        <THead>
          <Th>Order</Th>
          <Th>Customer</Th>
          <Th>Payment</Th>
          <Th className="hidden lg:table-cell">Fulfilment</Th>
          <Th align="right" className="hidden xl:table-cell">Items</Th>
          <Th align="right">Total</Th>
          <Th align="right">Date</Th>
        </THead>
        <tbody className={cx("transition-opacity duration-150", loading && items.length > 0 && "opacity-55")}>
          {showSkeleton ? (
            <SkeletonRows cols={7} />
          ) : error ? (
            <TableMessage cols={7}>
              <ErrorState compact message={error} onRetry={() => void load()} />
            </TableMessage>
          ) : items.length === 0 ? (
            <TableMessage cols={7}>
              <EmptyState
                compact
                icon="orders"
                title={filtered ? "No orders match" : "No app orders yet"}
                description={filtered ? "Try another search or payment status." : "Orders appear here when Shopify reports an order placed from the app."}
              />
            </TableMessage>
          ) : (
            items.map((o) => (
              <Tr key={o.id} onClick={() => void openDetail(o)} label={`Order ${o.orderName}`}>
                <Td className="num font-medium text-fg">{o.orderName}</Td>
                <Td className="max-w-[280px]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={o.customerName} email={o.customerEmail ?? undefined} size={26} />
                    <div className="min-w-0">
                      <div className="truncate text-fg">{o.customerName || "—"}</div>
                      <div className="truncate text-xs text-fg-subtle">{o.customerEmail || ""}</div>
                    </div>
                  </div>
                </Td>
                <Td>
                  <PaymentBadge s={o.financialStatus} />
                </Td>
                <Td className="hidden lg:table-cell">
                  <FulfilmentBadge s={o.fulfillmentStatus} />
                </Td>
                <Td align="right" className="num hidden xl:table-cell">
                  {itemCount(o) ?? "—"}
                </Td>
                <Td align="right" className="num font-medium text-fg">
                  {fmtMoney(o.total, o.currency)}
                </Td>
                <Td align="right" className="num whitespace-nowrap text-fg-subtle" title={fmtDateTime(o.orderDate)}>
                  {fmtDate(o.orderDate)}
                </Td>
              </Tr>
            ))
          )}
        </tbody>
      </TableFrame>
      {status ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-fg-subtle">
          <Icon name="info" size={13} />
          The payment filter applies on screen. The CSV export follows the search only and includes every status.
        </p>
      ) : null}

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
              className="inline-flex h-9 items-center gap-2 rounded-md bg-inverse px-3.5 text-base font-medium text-on-inverse transition-opacity hover:opacity-90"
            >
              Open in Shopify <Icon name="external" size={15} />
            </a>
          ) : null
        }
      >
        {detail ? (
          <div className="space-y-6">
            <div className="lit-hero -mx-5 -mt-5 border-b border-line-soft px-5 pb-5 pt-5">
              <div className="label-caps text-fg-subtle">Order total</div>
              <div className="figure mt-2 text-4xl leading-none text-fg">{fmtMoney(detail.total, detail.currency)}</div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <PaymentBadge s={detail.financialStatus} />
                <FulfilmentBadge s={detail.fulfillmentStatus} />
              </div>
            </div>

            <section>
              <h3 className="label-caps mb-2.5 text-fg-subtle">Customer</h3>
              <div className="flex items-center gap-3">
                <Avatar name={detail.customerName} email={detail.customerEmail ?? undefined} size={38} />
                <div className="min-w-0 text-base">
                  <div className="truncate font-medium text-fg">{detail.customerName || "Customer"}</div>
                  <div className="truncate text-sm text-fg-subtle">{detail.customerEmail || "No email on the order"}</div>
                </div>
              </div>
            </section>

            <section>
              <h3 className="label-caps mb-2.5 text-fg-subtle">
                Items {lines.length ? <span className="num normal-case tracking-normal">({lines.length})</span> : null}
              </h3>
              {detailLoading && lines.length === 0 ? (
                <Skeleton className="h-24 rounded-md" />
              ) : lines.length === 0 ? (
                <p className="text-base text-fg-subtle">No line items recorded.</p>
              ) : (
                <ul className="divide-y divide-line-soft rounded-md border border-line">
                  {lines.map((li, i) => (
                    <li key={li.shopifyLineItemId ?? i} className="flex items-start justify-between gap-3 px-3.5 py-3 text-base">
                      <div className="flex min-w-0 gap-3">
                        <span className="num mt-px flex h-6 min-w-6 shrink-0 items-center justify-center rounded-[6px] bg-sunken px-1 text-xs text-fg-muted ring-1 ring-inset ring-line">
                          {li.quantity}×
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-fg">{li.title}</div>
                          {li.sku ? <div className="num mt-0.5 text-xs text-fg-subtle">SKU {li.sku}</div> : null}
                        </div>
                      </div>
                      <span className="num shrink-0 text-fg-muted">{li.unitPrice ? fmtMoney(Number(li.unitPrice) * li.quantity, detail.currency) : "—"}</span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between bg-sunken/60 px-3.5 py-3 text-base">
                    <span className="font-medium text-fg">Total</span>
                    <span className="num font-semibold text-fg">{fmtMoney(detail.total, detail.currency)}</span>
                  </li>
                </ul>
              )}
            </section>

            <section>
              <h3 className="label-caps mb-1 text-fg-subtle">Reference</h3>
              <dl className="divide-y divide-line-soft text-base">
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-fg-subtle">Currency</dt>
                  <dd className="num text-fg">{detail.currency}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-fg-subtle">Shopify order</dt>
                  <dd>
                    <Mono>{detail.shopifyOrderId.replace("gid://shopify/Order/", "")}</Mono>
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-fg-subtle">Placed</dt>
                  <dd className="num text-fg">{fmtDateTime(detail.orderDate)}</dd>
                </div>
              </dl>
            </section>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
