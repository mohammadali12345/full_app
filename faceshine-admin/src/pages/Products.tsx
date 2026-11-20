import { useState } from "react";
import { listProducts } from "../api/products";
import { shopifyAdminUrl } from "../config/shop";
import { useAsync, useDebounced } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Badge, Button, EmptyState, ErrorState, Notice, PageHeader, SearchInput } from "../ui/primitives";
import { SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
import { fmtMoney, fmtNumber } from "../ui/format";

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

  return (
    <div>
      <PageHeader
        title="Products"
        description="The live Shopify catalog the app sells from. Products, prices and stock are managed in Shopify."
        actions={
          <>
            <Button icon="refresh" onClick={() => void reload()} loading={loading && !!data}>Refresh</Button>
            <a
              href={shopifyAdminUrl("products")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-sm bg-inverse px-3.5 text-[13.5px] font-medium text-on-inverse shadow-xs hover:opacity-90"
            >
              Manage in Shopify <Icon name="external" size={15} />
            </a>
          </>
        }
      />

      <TableFrame
        toolbar={
          <>
            <SearchInput
              className="w-full sm:w-80"
              value={search}
              onChange={(v) => {
                setSearch(v);
                resetPaging();
              }}
              placeholder="Search products (Shopify search syntax)"
              aria-label="Search products"
            />
            <span className="text-[12.5px] text-ink-500 sm:ml-auto">Stock shows the sum of tracked variants; “—” means not tracked or unknown.</span>
          </>
        }
        footer={
          <div className="flex items-center justify-between text-[13px] text-ink-500">
            <span>Page {pageNo}{products.length ? ` · ${products.length} shown` : ""}</span>
            <div className="flex gap-2">
              <Button size="sm" icon="chevronLeft" disabled={pageNo <= 1 || loading} onClick={() => setCursors((c) => c.slice(0, -1))}>Prev</Button>
              <Button
                size="sm"
                iconRight="chevronRight"
                disabled={!data?.pageInfo.hasNextPage || loading}
                onClick={() => data?.pageInfo.endCursor && setCursors((c) => [...c, data.pageInfo.endCursor])}
              >
                Next
              </Button>
            </div>
          </div>
        }
      >
        <THead>
          <Th>Product</Th>
          <Th>Status</Th>
          <Th align="right">Price</Th>
          <Th align="right" className="hidden sm:table-cell">Stock</Th>
          <Th className="hidden md:table-cell">SKU</Th>
          <Th align="right"><span className="sr-only">Open</span></Th>
        </THead>
        <tbody>
          {loading && !data ? (
            <SkeletonRows cols={6} />
          ) : error ? (
            <TableMessage cols={6}>
              <ErrorState compact message={error} onRetry={() => void reload()} />
            </TableMessage>
          ) : products.length === 0 ? (
            <TableMessage cols={6}>
              <EmptyState compact icon="products" title={q ? "No products match" : "No products"} />
            </TableMessage>
          ) : (
            products.map((p) => (
              <Tr key={p.id}>
                <Td>
                  <div className="flex items-center gap-3">
                    {p.image ? (
                      <img src={p.image} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-[8px] border border-ink-150 bg-ink-50 object-cover" />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-ink-100 text-ink-400"><Icon name="image" size={16} /></div>
                    )}
                    <div className="min-w-0">
                      <div className="max-w-[340px] truncate font-medium text-ink-900">{p.title}</div>
                      <div className="truncate text-[12px] text-ink-500">{p.handle}</div>
                    </div>
                  </div>
                </Td>
                <Td>{p.status === "active" ? <Badge tone="success" dot>Published</Badge> : <Badge dot>Draft</Badge>}</Td>
                <Td align="right" className="font-medium">{fmtMoney(p.price)}</Td>
                <Td align="right" className="hidden sm:table-cell">
                  {p.inventory == null ? <span className="text-ink-400">—</span> : p.inventory <= 0 ? <Badge tone="danger">{fmtNumber(p.inventory)}</Badge> : p.inventory < 5 ? <Badge tone="warning">{fmtNumber(p.inventory)}</Badge> : fmtNumber(p.inventory)}
                </Td>
                <Td className="hidden font-mono text-[12px] text-ink-500 md:table-cell">{p.sku || "—"}</Td>
                <Td align="right">
                  <a
                    href={shopifyAdminUrl("products", p.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-sm px-2 text-[12.5px] font-medium text-ink-600 hover:bg-ink-100 hover:text-ink-900"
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
      <Notice className="mt-4" tone="neutral">
        The previous “Sync with Shopify” and product create/edit screens were removed: sync only counted products without saving anything,
        and the create/edit/delete endpoints never existed on the backend.
      </Notice>
    </div>
  );
}
