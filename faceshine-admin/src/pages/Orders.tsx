import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listOrders } from "../api/orders";
import { useAsync } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { KpiCard } from "../ui/KpiCard";
import { EmptyState, ErrorState, Notice, PageHeader, SearchInput } from "../ui/primitives";
import { Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr, type SortDir } from "../ui/Table";
import { sortRows } from "../ui/sort";
import { fmtDate, fmtDateTime, fmtMoney, fmtNumber } from "../ui/format";

type SortKey = "date" | "total";
const PAGE = 25;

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
  const currency = rows[0]?.currency ?? "USD";
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));

  return (
    <div>
      <PageHeader
        eyebrow={<Link to="/loyalty" className="inline-flex items-center gap-1 hover:text-ink-900"><Icon name="chevronLeft" size={13} /> Loyalty</Link>}
        title="Point-earning orders"
        description="Paid orders that credited loyalty points, read from the points ledger (latest 500). For full order data use App orders."
        actions={
          <Link to="/app-sales" className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-ink-200 bg-surface px-3.5 text-[13.5px] font-medium shadow-xs hover:bg-ink-50">
            App orders <Icon name="arrowRight" size={15} />
          </Link>
        }
      />
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard label="Orders credited" icon="loyalty" loading={loading && !data} value={fmtNumber(rows.length)} />
        <KpiCard label="Order value credited" icon="orders" loading={loading && !data} value={fmtMoney(totalValue, currency, { compact: true })} />
      </div>
      <TableFrame
        toolbar={
          <SearchInput
            className="w-full sm:w-80"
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
      >
        <THead>
          <Th>Order</Th>
          <Th>Customer</Th>
          <Th align="right" sort={sort.key === "total" ? sort.dir : null} onSort={() => toggle("total")}>Total</Th>
          <Th align="right" className="hidden sm:table-cell">Points</Th>
          <Th sort={sort.key === "date" ? sort.dir : null} onSort={() => toggle("date")}>Credited</Th>
        </THead>
        <tbody>
          {loading && !data ? (
            <SkeletonRows cols={5} />
          ) : error ? (
            <TableMessage cols={5}><ErrorState compact message={error} onRetry={() => void reload()} /></TableMessage>
          ) : filtered.length === 0 ? (
            <TableMessage cols={5}><EmptyState compact icon="orders" title="No point-earning orders" /></TableMessage>
          ) : (
            filtered.slice((page - 1) * PAGE, page * PAGE).map((o) => (
              <Tr key={o.id} onClick={() => nav(`/orders/${encodeURIComponent(o.id)}`)}>
                <Td className="font-mono text-[12.5px] text-ink-700">{o.id.replace("gid://shopify/Order/", "#")}</Td>
                <Td className="truncate">{o.customerEmail ?? "—"}</Td>
                <Td align="right" className="font-medium">{fmtMoney(o.total, o.currency)}</Td>
                <Td align="right" className="hidden text-success-700 sm:table-cell">+{fmtNumber(Math.floor(o.total))}</Td>
                <Td className="whitespace-nowrap text-ink-500" title={fmtDateTime(o.createdAt)}>{fmtDate(o.createdAt)}</Td>
              </Tr>
            ))
          )}
        </tbody>
      </TableFrame>
      <Notice className="mt-4">
        Points shown follow the backend rule (1 point per whole currency unit of the order total). The former dashboard showed 10% of the total,
        which did not match what customers actually received.
      </Notice>
    </div>
  );
}
