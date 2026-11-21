import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listOrders } from "../api/orders";
import { useAsync } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { CountUp } from "../ui/CountUp";
import { cx } from "../ui/cx";
import { buttonClass } from "../ui/buttonStyles";
import { Card, EmptyState, ErrorState, PageHeader, SearchInput, Skeleton, Stat } from "../ui/primitives";
import { MobileList, MobileRow, MobileSkeleton, Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr, type SortDir } from "../ui/Table";
import { sortRows } from "../ui/sort";
import { fmtDate, fmtDateTime, fmtMoney, fmtNumber } from "../ui/format";

type SortKey = "date" | "total";
const PAGE = 25;
const shortId = (id: string) => id.replace("gid://shopify/Order/", "#");

/** Paid orders that earned loyalty points (from the loyalty ledger). Kept for point reconciliation. */
export default function Orders() {
  const nav = useNavigate();
  const { data, error, loading, reload } = useAsync(listOrders, []);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "date", dir: "desc" });
  const [page, setPage] = useState(1);
  const rows = useMemo(() => data ?? [], [data]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const r = rows.filter((o) => !term || o.id.toLowerCase().includes(term) || (o.customerEmail ?? "").toLowerCase().includes(term));
    return sortRows(r, (o) => (sort.key === "date" ? new Date(o.createdAt).getTime() : o.total), sort.dir);
  }, [rows, q, sort]);
  const totalValue = rows.reduce((s, o) => s + o.total, 0);
  // Same rule as the backend: 1 point per whole currency unit of each order.
  const totalPoints = rows.reduce((s, o) => s + Math.floor(o.total), 0);
  const currency = rows[0]?.currency ?? "USD";
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
  const firstLoad = loading && !data;
  const pageRows = filtered.slice((page - 1) * PAGE, page * PAGE);
  const open = (id: string) => nav(`/orders/${encodeURIComponent(id)}`);

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link to="/loyalty" className="inline-flex items-center gap-1 rounded-sm hover:text-fg">
            <Icon name="chevronLeft" size={13} /> Loyalty
          </Link>
        }
        title="Point-earning orders"
        description="Paid orders that credited loyalty points, read from the points ledger (latest 500). For full order data use App orders."
        actions={
          <Link to="/app-sales" className={buttonClass("secondary")}>
            App orders <Icon name="arrowRight" size={15} />
          </Link>
        }
      />

      <Card lit hero padded={false} className="mb-5">
        <div className="grid grid-cols-2 lg:grid-cols-3">
          {[
            { k: "Orders credited", v: rows.length, f: fmtNumber, hint: "Paid orders in the ledger" },
            { k: "Order value credited", v: totalValue, f: (n: number) => fmtMoney(n, currency, { compact: true }), hint: "Sum of order totals" },
            { k: "Points credited", v: totalPoints, f: fmtNumber, hint: "1 point per whole currency unit" },
          ].map((s, i) => (
            <div key={s.k} className={cx("border-line-soft p-4 sm:p-5", i === 1 && "border-l", i === 2 && "col-span-2 border-t lg:col-span-1 lg:border-l lg:border-t-0")}>
              {firstLoad ? (
                <div>
                  <div className="label-caps text-fg-subtle">{s.k}</div>
                  <Skeleton className="mt-2.5 h-7 w-24" />
                  <Skeleton className="mt-2.5 h-3 w-28" />
                </div>
              ) : (
                <Stat label={s.k} value={<CountUp value={s.v} format={s.f} />} hint={s.hint} />
              )}
            </div>
          ))}
        </div>
      </Card>

      <TableFrame
        toolbar={
          <SearchInput
            className="w-full md:w-80"
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Search order ID or email"
            aria-label="Search orders"
          />
        }
        footer={<Pagination page={page} pageSize={PAGE} total={filtered.length} onPage={setPage} label="orders" />}
        mobile={
          firstLoad ? (
            <MobileSkeleton />
          ) : error ? (
            <ErrorState compact message={error} onRetry={() => void reload()} />
          ) : filtered.length === 0 ? (
            <EmptyState compact icon="orders" title="No point-earning orders" />
          ) : (
            <MobileList label="Point-earning orders">
              {pageRows.map((o) => (
                <MobileRow
                  key={o.id}
                  onClick={() => open(o.id)}
                  title={<span className="num">{shortId(o.id)}</span>}
                  figure={fmtMoney(o.total, o.currency)}
                  subtitle={o.customerEmail ?? "No email"}
                  meta={
                    <>
                      <span className="num rounded-[5px] bg-success-50 px-1.5 py-0.5 text-2xs font-semibold text-success-700">+{fmtNumber(Math.floor(o.total))} pts</span>
                      <span className="num text-xs text-fg-subtle">{fmtDate(o.createdAt)}</span>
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
          <Th align="right" sort={sort.key === "total" ? sort.dir : null} onSort={() => toggle("total")}>
            Total
          </Th>
          <Th align="right">Points</Th>
          <Th align="right" sort={sort.key === "date" ? sort.dir : null} onSort={() => toggle("date")}>
            Credited
          </Th>
        </THead>
        <tbody className={cx("transition-opacity duration-150", loading && data && "opacity-55")}>
          {firstLoad ? (
            <SkeletonRows cols={5} />
          ) : error ? (
            <TableMessage cols={5}>
              <ErrorState compact message={error} onRetry={() => void reload()} />
            </TableMessage>
          ) : filtered.length === 0 ? (
            <TableMessage cols={5}>
              <EmptyState compact icon="orders" title="No point-earning orders" />
            </TableMessage>
          ) : (
            pageRows.map((o) => (
              <Tr key={o.id} onClick={() => open(o.id)} label={`Order ${shortId(o.id)}`}>
                <Td className="num font-medium text-fg">{shortId(o.id)}</Td>
                <Td className="max-w-[320px] truncate text-fg-muted">{o.customerEmail ?? "—"}</Td>
                <Td align="right" className="num font-medium text-fg">
                  {fmtMoney(o.total, o.currency)}
                </Td>
                <Td align="right" className="num text-success-700">
                  +{fmtNumber(Math.floor(o.total))}
                </Td>
                <Td align="right" className="num whitespace-nowrap text-fg-subtle" title={fmtDateTime(o.createdAt)}>
                  {fmtDate(o.createdAt)}
                </Td>
              </Tr>
            ))
          )}
        </tbody>
      </TableFrame>
      <p className="mt-3 flex gap-1.5 text-xs leading-relaxed text-fg-subtle">
        <Icon name="info" size={13} className="mt-px shrink-0" />
        Points follow the backend rule (1 point per whole currency unit of the order total). The former dashboard showed 10% of the total, which
        did not match what customers actually received.
      </p>
    </div>
  );
}
