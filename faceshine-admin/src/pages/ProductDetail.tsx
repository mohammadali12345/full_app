import { Link, useParams } from "react-router-dom";
import { shopifyAdminUrl } from "../config/shop";
import { Icon } from "../ui/Icon";
import { Card, EmptyState } from "../ui/primitives";

/** Old /products/:id links (the former create/edit form, which had no backend) now point to Shopify. */
export default function ProductDetail() {
  const { productId } = useParams<{ productId: string }>();
  const gid = productId && /^\d+$/.test(productId) ? `gid://shopify/Product/${productId}` : decodeURIComponent(productId ?? "");
  return (
    <Card>
      <EmptyState
        icon="products"
        title="Products are edited in Shopify"
        description="The admin shows the catalog read-only so prices and stock have one source of truth."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/products" className="inline-flex h-9 items-center rounded-sm border border-ink-200 px-3.5 text-[13.5px] font-medium hover:bg-ink-50">
              Back to products
            </Link>
            <a
              href={shopifyAdminUrl("products", productId === "new" ? null : gid)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-sm bg-inverse px-3.5 text-[13.5px] font-medium text-on-inverse hover:opacity-90"
            >
              Open in Shopify <Icon name="external" size={15} />
            </a>
          </div>
        }
      />
    </Card>
  );
}
