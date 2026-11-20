import { Link, useParams } from "react-router-dom";
import { getOrder } from "../api/orders";
import { shopifyAdminUrl } from "../config/shop";
import { useAsync } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Badge, Card, CardHeader, ErrorState, KeyValue, Notice, PageHeader, Skeleton } from "../ui/primitives";
import { fmtDateTime, fmtMoney, fmtNumber } from "../ui/format";

export default function OrderDetails() {
  const { orderId = "" } = useParams<{ orderId: string }>();
  const { data, error, loading, reload } = useAsync(() => getOrder(orderId), [orderId]);
  const isShopifyGid = orderId.startsWith("gid://shopify/Order/");

  return (
    <div>
      <PageHeader
        eyebrow={<Link to="/orders" className="inline-flex items-center gap-1 hover:text-ink-900"><Icon name="chevronLeft" size={13} /> Point-earning orders</Link>}
        title={`Order ${orderId.replace("gid://shopify/Order/", "#")}`}
        actions={
          isShopifyGid ? (
            <a
              href={shopifyAdminUrl("orders", orderId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-sm bg-inverse px-3.5 text-[13.5px] font-medium text-on-inverse hover:opacity-90"
            >
              Open in Shopify <Icon name="external" size={15} />
            </a>
          ) : null
        }
      />
      {error ? (
        <Card><ErrorState message={error} onRetry={() => void reload()} /></Card>
      ) : loading || !data ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card>
            <CardHeader title="Summary" actions={<Badge tone="success" dot>Paid</Badge>} />
            <KeyValue
              className="mt-3"
              items={[
                { label: "Total", value: fmtMoney(data.total, data.currency) },
                { label: "Points credited", value: `+${fmtNumber(Math.floor(data.total))}` },
                { label: "Credited at", value: fmtDateTime(data.createdAt) },
                { label: "Customer", value: data.customerName ? `${data.customerName} · ${data.customerEmail ?? ""}` : data.customerEmail ?? "—" },
                { label: "Payment status", value: data.paymentStatus ?? "—" },
              ]}
            />
          </Card>
          <div className="space-y-4">
            <Notice tone="info" title="Fulfil, refund or cancel in Shopify">
              The old Fulfil and Refund buttons called endpoints the backend does not have, so they never worked. Order actions belong in Shopify,
              where they also notify the customer and update stock.
            </Notice>
            <Notice>Line items are not stored with loyalty credits. The matching entry in App orders has the full item list.</Notice>
          </div>
        </div>
      )}
    </div>
  );
}
