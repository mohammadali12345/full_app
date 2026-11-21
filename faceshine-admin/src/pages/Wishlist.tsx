import { useMemo, useState } from "react";
import api from "../api/client";
import { useAsync } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Link } from "react-router-dom";
import { CountUp } from "../ui/CountUp";
import { cx } from "../ui/cx";
import { buttonClass } from "../ui/buttonStyles";
import { Avatar, Card, EmptyState, ErrorState, Meter, PageHeader, SearchInput, Segmented, Skeleton, Stat } from "../ui/primitives";
import { MobileList, MobileRow, MobileSkeleton, Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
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

  const firstLoad = loading && !data;
  const pageProducts = filteredProducts.slice((page - 1) * PAGE, page * PAGE);
  const pageItems = filteredItems.slice((page - 1) * PAGE, page * PAGE);
  const rankOf = (gid: string) => byProduct.findIndex((p) => p.gid === gid) + 1;
  const empty = <EmptyState compact icon="heart" title={term ? "No saves match" : "No wishlist items"} description={term ? "Try another search." : undefined} />;

  return (
    <div>
      <PageHeader
        eyebrow="Demand · saved in the app"
        title="Wishlists"
        description="Products customers saved in the app: a direct signal of demand for restocks, offers and push campaigns."
      />

      <Card lit hero padded={false} className="mb-5">
        <div className="grid grid-cols-2 sm:grid-cols-3">
          {[
            { k: "Saved items", v: items.length, hint: `${fmtNumber(byProduct.length)} distinct products` },
            { k: "Customers with a wishlist", v: customers, hint: "Distinct app accounts" },
            { k: "Added in last 7 days", v: last7, hint: "By save date" },
          ].map((s, i) => (
            <div key={s.k} className={cx("border-line-soft p-4 sm:p-5", i === 1 && "border-l", i === 2 && "col-span-2 border-t sm:col-span-1 sm:border-l sm:border-t-0")}>
              {firstLoad ? (
                <div>
                  <div className="label-caps text-fg-subtle">{s.k}</div>
                  <Skeleton className="mt-2.5 h-7 w-20" />
                  <Skeleton className="mt-2.5 h-3 w-28" />
                </div>
              ) : (
                <Stat label={s.k} value={<CountUp value={s.v} format={fmtNumber} />} hint={s.hint} />
              )}
            </div>
          ))}
        </div>
      </Card>

      {error && !data ? (
        <Card>
          <ErrorState message={error} onRetry={() => void reload()} />
        </Card>
      ) : (
        <TableFrame
          toolbar={
            <div className="flex w-full flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
              <SearchInput
                className="w-full md:w-72"
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setPage(1);
                }}
                placeholder={view === "products" ? "Search products" : "Search product or customer"}
                aria-label="Search wishlists"
              />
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
          }
          footer={<Pagination page={page} pageSize={PAGE} total={rows.length} onPage={setPage} label={view === "products" ? "products" : "saves"} />}
          mobile={
            firstLoad ? (
              <MobileSkeleton />
            ) : rows.length === 0 ? (
              empty
            ) : view === "products" ? (
              <ul className="divide-y divide-line-soft" aria-label="Most saved products">
                {pageProducts.map((p) => (
                  <li key={p.gid} className="flex gap-3 px-4 py-3.5">
                    <ProductThumb src={p.image} size={48} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="line-clamp-2 font-medium text-fg">{p.title}</span>
                        <span className="num shrink-0 text-sm font-semibold text-fg">{p.count}</span>
                      </div>
                      <div className="mt-2">
                        <Meter value={p.count} max={max} lit={rankOf(p.gid) === 1} label={`${p.count} customers`} />
                      </div>
                      <div className="mt-1.5 flex justify-between text-xs text-fg-subtle">
                        <span className="num">{p.price ?? ""}</span>
                        <span>last {fmtRelative(p.last)}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <MobileList label="All saves">
                {pageItems.map((it) => (
                  <MobileRow
                    key={it.id}
                    leading={<ProductThumb src={it.imageUrl ?? null} size={40} />}
                    title={it.title ?? "Untitled product"}
                    subtitle={it.user.name || it.user.email}
                    meta={<span className="num text-xs text-fg-subtle">{fmtDate(it.addedAt)}</span>}
                  />
                ))}
              </MobileList>
            )
          }
        >
          {view === "products" ? (
            <>
              <THead>
                <Th className="w-12">#</Th>
                <Th>Product</Th>
                <Th className="w-[38%]">Saved by</Th>
                <Th align="right" className="hidden lg:table-cell">
                  Last saved
                </Th>
              </THead>
              <tbody>
                {firstLoad ? (
                  <SkeletonRows cols={4} />
                ) : filteredProducts.length === 0 ? (
                  <TableMessage cols={4}>{empty}</TableMessage>
                ) : (
                  pageProducts.map((p) => {
                    const rank = rankOf(p.gid);
                    return (
                      <Tr key={p.gid}>
                        <Td className={cx("num text-sm", rank === 1 ? "font-semibold text-accent" : "text-fg-subtle")}>{String(rank).padStart(2, "0")}</Td>
                        <Td className="py-2">
                          <div className="flex min-w-0 items-center gap-3">
                            <ProductThumb src={p.image} />
                            <div className="min-w-0">
                              <div className="max-w-[360px] truncate font-medium text-fg">{p.title}</div>
                              <div className="num text-xs text-fg-subtle">{p.price ?? ""}</div>
                            </div>
                          </div>
                        </Td>
                        <Td>
                          <div className="flex items-center gap-3">
                            <div className="min-w-0 flex-1">
                              <Meter value={p.count} max={max} lit={rank === 1} />
                            </div>
                            <span className="w-24 shrink-0 text-right text-sm text-fg-muted">
                              <span className="num font-semibold text-fg">{p.count}</span> {p.count === 1 ? "customer" : "customers"}
                            </span>
                          </div>
                        </Td>
                        <Td align="right" className="hidden whitespace-nowrap text-fg-subtle lg:table-cell">
                          {fmtRelative(p.last)}
                        </Td>
                      </Tr>
                    );
                  })
                )}
              </tbody>
            </>
          ) : (
            <>
              <THead>
                <Th>Product</Th>
                <Th>Customer</Th>
                <Th align="right">Saved</Th>
              </THead>
              <tbody>
                {firstLoad ? (
                  <SkeletonRows cols={3} />
                ) : filteredItems.length === 0 ? (
                  <TableMessage cols={3}>{empty}</TableMessage>
                ) : (
                  pageItems.map((it) => (
                    <Tr key={it.id}>
                      <Td className="py-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <ProductThumb src={it.imageUrl ?? null} size={32} />
                          <span className="max-w-[360px] truncate font-medium text-fg">{it.title ?? "Untitled product"}</span>
                        </div>
                      </Td>
                      <Td className="max-w-[300px]">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={it.user.name} email={it.user.email} size={26} />
                          <span className="truncate text-fg-muted">{it.user.name || it.user.email}</span>
                        </div>
                      </Td>
                      <Td align="right" className="num whitespace-nowrap text-fg-subtle" title={fmtDateTime(it.addedAt)}>
                        {fmtDate(it.addedAt)}
                      </Td>
                    </Tr>
                  ))
                )}
              </tbody>
            </>
          )}
        </TableFrame>
      )}
      {byProduct.length > 0 ? (
        <div className="mt-5 flex flex-col gap-3 rounded-lg border border-dashed border-line-strong/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex gap-3">
            <Icon name="sparkle" size={18} className="mt-0.5 shrink-0 text-accent" />
            <div>
              <div className="font-medium text-fg">Use this</div>
              <p className="mt-0.5 text-sm text-fg-subtle">Products with many saves are good candidates for a Product push when they are back in stock or on offer.</p>
            </div>
          </div>
          <Link to="/push" className={buttonClass("secondary", "sm", "self-start sm:self-auto")}>
            Open Push composer <Icon name="arrowRight" size={14} />
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function ProductThumb({ src, size = 40 }: { src: string | null; size?: number }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className="shrink-0 rounded-[8px] border border-line bg-white object-cover" style={{ width: size, height: size }} />
  ) : (
    <div className="flex shrink-0 items-center justify-center rounded-[8px] border border-line-soft bg-sunken text-fg-faint" style={{ width: size, height: size }}>
      <Icon name="image" size={15} />
    </div>
  );
}
