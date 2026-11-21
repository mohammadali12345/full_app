import { useState } from "react";
import { listProducts } from "../api/products";
import { shopifyAdminUrl } from "../config/shop";
import { useAsync, useDebounced } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { cx } from "../ui/cx";
import { buttonClass } from "../ui/buttonStyles";
import { Badge, Button, EmptyState, ErrorState, PageHeader, SearchInput } from "../ui/primitives";
import { MobileSkeleton, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
import { fmtMoney, fmtNumber } from "../ui/format";

function Thumb({ src, size = 40 }: { src?: string | null; size?: number }) {
  return src ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      className="shrink-0 rounded-[8px] border border-line bg-white object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <div className="flex shrink-0 items-center justify-center rounded-[8px] border border-line-soft bg-sunken text-fg-faint" style={{ width: size, height: size }}>
      <Icon name="image" size={16} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return status === "active" ? (
    <Badge tone="success" dot>
      Published
    </Badge>
  ) : (
    <Badge dot>Draft</Badge>
  );
}

/** Stock: thresholds unchanged (≤0 danger, <5 warning); "—" when not tracked. */
function Stock({ n, withLabel }: { n: number | null | undefined; withLabel?: boolean }) {
  if (n == null) return <span className="text-fg-subtle">{withLabel ? "Stock not tracked" : "—"}</span>;
  const label = withLabel ? ` in stock` : "";
  if (n <= 0)
    return (
      <Badge tone="danger">
        <span className="num">{fmtNumber(n)}</span>
        {label}
      </Badge>
    );
  if (n < 5)
    return (
      <Badge tone="warning">
        <span className="num">{fmtNumber(n)}</span>
        {label}
      </Badge>
    );
  return withLabel ? (
    <Badge>
      <span className="num">{fmtNumber(n)}</span>
      {label}
    </Badge>
  ) : (
    <span className="num">{fmtNumber(n)}</span>
  );
}

/** Read-only Shopify catalog. Editing stays in Shopify so there is one source of truth. */
export default function Products() {
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 350);
  // Cursor stack: index 0 = first page.
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const after = cursors[cursors.length - 1];
  const { data, error, loading, reload } = useAsync(() => listProducts({ search: q, after, first: 25 }), [q, after]);

  const resetPaging = () => setCursors([null]);
  const products = data?.products ?? [];
  const pageNo = cursors.length;
  const firstLoad = loading && !data;
  const emptyTitle = q ? "No products match" : "No products";

  return (
    <div>
      <PageHeader
        eyebrow="Commerce · Shopify catalog, read-only"
        title="Products"
        description="The live Shopify catalog the app sells from. Products, prices and stock are managed in Shopify."
        actions={
          <>
            <Button icon="refresh" onClick={() => void reload()} loading={loading && !!data}>
              Refresh
            </Button>
            <a href={shopifyAdminUrl("products")} target="_blank" rel="noreferrer" className={buttonClass("inverse")}>
              Manage in Shopify <Icon name="external" size={15} />
            </a>
          </>
        }
      />

      <TableFrame
        toolbar={
          <div className="flex w-full flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <SearchInput
              className="w-full md:w-80"
              value={search}
              onChange={(v) => {
                setSearch(v);
                resetPaging();
              }}
              placeholder="Search products (Shopify search syntax)"
              aria-label="Search products"
            />
            <span className="text-xs text-fg-subtle">Stock is the sum of tracked variants; “—” means not tracked or unknown.</span>
          </div>
        }
        footer={
          <div className="flex items-center justify-between text-sm text-fg-subtle">
            <span className="num">
              Page {pageNo}
              {products.length ? <span className="font-sans"> · {products.length} shown</span> : null}
            </span>
            <div className="flex gap-2">
              <Button size="sm" icon="chevronLeft" disabled={pageNo <= 1 || loading} onClick={() => setCursors((c) => c.slice(0, -1))} aria-label="Previous page">
                <span className="hidden sm:inline">Prev</span>
              </Button>
              <Button
                size="sm"
                iconRight="chevronRight"
                disabled={!data?.pageInfo.hasNextPage || loading}
                onClick={() => data?.pageInfo.endCursor && setCursors((c) => [...c, data.pageInfo.endCursor])}
                aria-label="Next page"
              >
                <span className="hidden sm:inline">Next</span>
              </Button>
            </div>
          </div>
        }
        mobile={
          firstLoad ? (
            <MobileSkeleton />
          ) : error ? (
            <ErrorState compact message={error} onRetry={() => void reload()} />
          ) : products.length === 0 ? (
            <EmptyState compact icon="products" title={emptyTitle} />
          ) : (
            <ul className="divide-y divide-line-soft" aria-label="Products">
              {products.map((p) => (
                <li key={p.id}>
                  <a
                    href={shopifyAdminUrl("products", p.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex gap-3 px-4 py-3.5 active:bg-hover"
                    aria-label={`Open ${p.title} in Shopify`}
                  >
                    <Thumb src={p.image} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="line-clamp-2 font-medium text-fg">{p.title}</span>
                        <span className="num shrink-0 font-medium text-fg">{fmtMoney(p.price)}</span>
                      </span>
                      <span className="num mt-0.5 block truncate text-xs text-fg-subtle">{p.sku || p.handle}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={p.status} />
                        <Stock n={p.inventory} withLabel />
                      </span>
                    </span>
                    <Icon name="external" size={14} className="mt-1 shrink-0 text-fg-faint" />
                  </a>
                </li>
              ))}
            </ul>
          )
        }
      >
        <THead>
          <Th>Product</Th>
          <Th>Status</Th>
          <Th align="right">Price</Th>
          <Th align="right">Stock</Th>
          <Th className="hidden lg:table-cell">SKU</Th>
          <Th align="right">
            <span className="sr-only">Open</span>
          </Th>
        </THead>
        <tbody className={cx("transition-opacity duration-150", loading && data && "opacity-55")}>
          {firstLoad ? (
            <SkeletonRows cols={6} />
          ) : error ? (
            <TableMessage cols={6}>
              <ErrorState compact message={error} onRetry={() => void reload()} />
            </TableMessage>
          ) : products.length === 0 ? (
            <TableMessage cols={6}>
              <EmptyState compact icon="products" title={emptyTitle} />
            </TableMessage>
          ) : (
            products.map((p) => (
              <Tr key={p.id}>
                <Td className="py-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <Thumb src={p.image} />
                    <div className="min-w-0">
                      <div className="max-w-[360px] truncate font-medium text-fg">{p.title}</div>
                      <div className="num truncate text-2xs text-fg-subtle">{p.handle}</div>
                    </div>
                  </div>
                </Td>
                <Td>
                  <StatusBadge status={p.status} />
                </Td>
                <Td align="right" className="num font-medium text-fg">
                  {fmtMoney(p.price)}
                </Td>
                <Td align="right">
                  <Stock n={p.inventory} />
                </Td>
                <Td className="num hidden text-xs text-fg-subtle lg:table-cell">{p.sku || "—"}</Td>
                <Td align="right">
                  <a
                    href={shopifyAdminUrl("products", p.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-sm px-2 text-sm font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg"
                    aria-label={`Open ${p.title} in Shopify`}
                  >
                    Shopify <Icon name="external" size={13} />
                  </a>
                </Td>
              </Tr>
            ))
          )}
        </tbody>
      </TableFrame>
      <p className="mt-3 flex gap-1.5 text-xs leading-relaxed text-fg-subtle">
        <Icon name="info" size={13} className="mt-px shrink-0" />
        The previous “Sync with Shopify” and product create/edit screens were removed: sync only counted products without saving anything, and the
        create/edit/delete endpoints never existed on the backend.
      </p>
    </div>
  );
}
