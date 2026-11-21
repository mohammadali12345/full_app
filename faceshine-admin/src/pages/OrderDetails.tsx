import { Link, useParams } from "react-router-dom";
import { getOrder } from "../api/orders";
import { shopifyAdminUrl } from "../config/shop";
import { useAsync } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { buttonClass } from "../ui/buttonStyles";
import { Avatar, Badge, Card, CardHeader, ErrorState, KeyValue, Mono, Notice, PageHeader, Skeleton } from "../ui/primitives";
import { fmtDateTime, fmtMoney, fmtNumber } from "../ui/format";

export default function OrderDetails() {
  const { orderId = "" } = useParams<{ orderId: string }>();
  const { data, error, loading, reload } = useAsync(() => getOrder(orderId), [orderId]);
  // Webhook rows carry Shopify's numeric order id; older rows a GID. Both open the order in Shopify.
  const isShopifyGid = orderId.startsWith("gid://shopify/Order/") || /^\d+$/.test(orderId);

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link to="/orders" className="inline-flex items-center gap-1 rounded-sm hover:text-fg">
            <Icon name="chevronLeft" size={13} /> Point-earning orders
          </Link>
        }
        title={`Order ${orderId.replace("gid://shopify/Order/", "#")}`}
        actions={
          isShopifyGid ? (
            <a href={shopifyAdminUrl("orders", orderId)} target="_blank" rel="noreferrer" className={buttonClass("inverse")}>
              Open in Shopify <Icon name="external" size={15} />
            </a>
          ) : null
        }
      />
      {error ? (
        <Card>
          <ErrorState message={error} onRetry={() => void reload()} />
        </Card>
      ) : loading || !data ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-72" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card lit padded={false}>
            <div className="lit-hero rounded-t-lg border-b border-line-soft p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="label-caps text-fg-subtle">Order total</div>
                  <div className="figure mt-2 text-4xl leading-none text-fg">{fmtMoney(data.total, data.currency)}</div>
                </div>
                <Badge tone="success" dot>
                  Paid
                </Badge>
              </div>
              <div className="mt-4 inline-flex items-center gap-2 rounded-md bg-success-50 px-2.5 py-1.5 text-sm text-success-700 ring-1 ring-inset ring-success-500/25">
                <Icon name="loyalty" size={14} />
                <span>
                  <span className="num font-semibold">+{fmtNumber(Math.floor(data.total))}</span> points credited
                </span>
              </div>
            </div>
            <div className="p-4 sm:p-5">
              <CardHeader eyebrow="Ledger entry" title="Summary" />
              {data.customerEmail || data.customerName ? (
                <div className="mt-4 flex items-center gap-3">
                  <Avatar name={data.customerName} email={data.customerEmail ?? undefined} size={36} />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-fg">{data.customerName || data.customerEmail}</div>
                    {data.customerName && data.customerEmail ? <div className="truncate text-sm text-fg-subtle">{data.customerEmail}</div> : null}
                  </div>
                </div>
              ) : null}
              <KeyValue
                className="mt-3"
                items={[
                  { label: "Total", value: <span className="num">{fmtMoney(data.total, data.currency)}</span> },
                  { label: "Points credited", value: <span className="num text-success-700">+{fmtNumber(Math.floor(data.total))}</span> },
                  { label: "Credited at", value: <span className="num">{fmtDateTime(data.createdAt)}</span> },
                  ...(data.customerEmail || data.customerName ? [] : [{ label: "Customer", value: "—" }]),
                  { label: "Payment status", value: data.paymentStatus ?? "—" },
                  ...(isShopifyGid ? [{ label: "Shopify order", value: <Mono>{orderId.replace("gid://shopify/Order/", "")}</Mono> }] : []),
                ]}
              />
            </div>
          </Card>
          <div className="space-y-4">
            <Notice tone="info" title="Fulfil, refund or cancel in Shopify">
              The old Fulfil and Refund buttons called endpoints the backend does not have, so they never worked. Order actions belong in Shopify,
              where they also notify the customer and update stock.
            </Notice>
            <Notice>
              Line items are not stored with loyalty credits. The matching entry in{" "}
              <Link to="/app-sales" className="font-medium text-fg underline decoration-line-strong underline-offset-2 hover:decoration-fg">
                App orders
              </Link>{" "}
              has the full item list.
            </Notice>
          </div>
        </div>
      )}
    </div>
  );
}
