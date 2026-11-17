import { useMemo, useState } from "react";
import api from "../api/client";
import { useAsync } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { KpiCard } from "../ui/KpiCard";
import { Avatar, Card, CardHeader, EmptyState, ErrorState, PageHeader, SearchInput, Segmented } from "../ui/primitives";
import { Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
import { fmtDate, fmtDateTime, fmtNumber, fmtRelative } from "../ui/format";

interface WishlistItem {
  id: string;
  productGid: string;
  title: string | null;
  imageUrl?: string | null;
  price?: string | null;
  addedAt: string;
  user: { id: string; email: string; name?: string | null };
}
const PAGE = 25;

export default function Wishlist() {
  const { data, error, loading, reload } = useAsync(
    () => api.get<{ wishlist: WishlistItem[] }>("/admin/wishlist").then((r) => r.data.wishlist),
    []
  );
  const [view, setView] = useState<"products" | "items">("products");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const items = useMemo(() => data ?? [], [data]);
  const term = q.trim().toLowerCase();

  const byProduct = useMemo(() => {
    const m = new Map<string, { gid: string; title: string; image: string | null; price: string | null; count: number; last: string }>();
    for (const it of items) {
      const cur = m.get(it.productGid) ?? { gid: it.productGid, title: it.title ?? "Untitled product", image: it.imageUrl ?? null, price: it.price ?? null, count: 0, last: it.addedAt };
      cur.count++;
      if (it.addedAt > cur.last) cur.last = it.addedAt;
      m.set(it.productGid, cur);
    }
    return [...m.values()].sort((a, b) => b.count - a.count);
  }, [items]);

  const filteredItems = items.filter(
    (it) => !term || (it.title ?? "").toLowerCase().includes(term) || it.user.email.toLowerCase().includes(term) || (it.user.name ?? "").toLowerCase().includes(term)
  );
  const filteredProducts = byProduct.filter((p) => !term || p.title.toLowerCase().includes(term));
  const customers = new Set(items.map((i) => i.user.id)).size;
  const last7 = items.filter((i) => Date.now() - new Date(i.addedAt).getTime() < 7 * 86400000).length;
  const max = Math.max(1, ...byProduct.map((p) => p.count));
  const rows = view === "products" ? filteredProducts : filteredItems;

  return (
    <div>
      <PageHeader title="Wishlists" description="Products customers saved in the app — a direct signal of demand for restocks, offers and push campaigns." />

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Saved items" icon="heart" loading={loading && !data} value={fmtNumber(items.length)} />
        <KpiCard label="Customers with a wishlist" icon="users" loading={loading && !data} value={fmtNumber(customers)} />
        <KpiCard label="Added in last 7 days" icon="clock" loading={loading && !data} value={fmtNumber(last7)} />
      </div>

      {error && !data ? (
        <Card><ErrorState message={error} onRetry={() => void reload()} /></Card>
      ) : (
        <TableFrame
          toolbar={
            <>
              <SearchInput
                className="w-full sm:w-72"
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setPage(1);
                }}
                placeholder={view === "products" ? "Search products" : "Search product or customer"}
                aria-label="Search wishlists"
              />
              <div className="sm:ml-auto">
                <Segmented
                  size="sm"
                  label="View"
                  value={view}
                  onChange={(v) => {
                    setView(v);
                    setPage(1);
                  }}
                  options={[
                    { value: "products", label: "By product" },
                    { value: "items", label: "All saves" },
                  ]}
                />
              </div>
            </>
          }
          footer={<Pagination page={page} pageSize={PAGE} total={rows.length} onPage={setPage} label={view === "products" ? "products" : "saves"} />}
        >
          {view === "products" ? (
            <>
              <THead>
                <Th>Product</Th>
                <Th className="w-[40%]">Saved by</Th>
                <Th className="hidden md:table-cell">Last saved</Th>
              </THead>
              <tbody>
                {loading && !data ? (
                  <SkeletonRows cols={3} />
                ) : filteredProducts.length === 0 ? (
                  <TableMessage cols={3}><EmptyState compact icon="heart" title="No wishlist items" /></TableMessage>
                ) : (
                  filteredProducts.slice((page - 1) * PAGE, page * PAGE).map((p) => (
                    <Tr key={p.gid}>
                      <Td>
                        <div className="flex items-center gap-3">
                          {p.image ? (
                            <img src={p.image} alt="" loading="lazy" className="h-10 w-10 rounded-[8px] border border-ink-150 object-cover" />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-ink-100 text-ink-400"><Icon name="image" size={16} /></div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-medium text-ink-900">{p.title}</div>
                            <div className="text-[12px] text-ink-500">{p.price ?? ""}</div>
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(p.count / max) * 100}%` }} />
                          </div>
                          <span className="w-16 text-right text-[13px] font-medium tabular">{p.count} {p.count === 1 ? "customer" : "customers"}</span>
                        </div>
                      </Td>
                      <Td className="hidden text-ink-500 md:table-cell">{fmtRelative(p.last)}</Td>
                    </Tr>
                  ))
                )}
              </tbody>
            </>
          ) : (
            <>
              <THead>
                <Th>Product</Th>
                <Th>Customer</Th>
                <Th className="hidden md:table-cell">Saved</Th>
              </THead>
              <tbody>
                {loading && !data ? (
                  <SkeletonRows cols={3} />
                ) : filteredItems.length === 0 ? (
                  <TableMessage cols={3}><EmptyState compact icon="heart" title="No wishlist items" /></TableMessage>
                ) : (
                  filteredItems.slice((page - 1) * PAGE, page * PAGE).map((it) => (
                    <Tr key={it.id}>
                      <Td className="font-medium text-ink-900">{it.title ?? "Untitled product"}</Td>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={it.user.name} email={it.user.email} size={26} />
                          <span className="truncate">{it.user.name || it.user.email}</span>
                        </div>
                      </Td>
                      <Td className="hidden whitespace-nowrap text-ink-500 md:table-cell" title={fmtDateTime(it.addedAt)}>{fmtDate(it.addedAt)}</Td>
                    </Tr>
                  ))
                )}
              </tbody>
            </>
          )}
        </TableFrame>
      )}
      {byProduct.length > 0 ? (
        <Card className="mt-5">
          <CardHeader title="Use this" description="Products with many saves are good candidates for a Product push when they are back in stock or on offer." />
        </Card>
      ) : null}
    </div>
  );
}
