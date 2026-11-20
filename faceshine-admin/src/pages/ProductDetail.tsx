import { Link, useParams } from "react-router-dom";
import { shopifyAdminUrl } from "../config/shop";
import { Icon } from "../ui/Icon";
import { buttonClass } from "../ui/buttonStyles";
import { Card, EmptyState, PageHeader } from "../ui/primitives";

/** Old /products/:id links (the former create/edit form, which had no backend) now point to Shopify. */
export default function ProductDetail() {
  const { productId } = useParams<{ productId: string }>();
  const gid = productId && /^\d+$/.test(productId) ? `gid://shopify/Product/${productId}` : decodeURIComponent(productId ?? "");
  return (
    <div>
      <PageHeader
        eyebrow={
          <Link to="/products" className="inline-flex items-center gap-1 rounded-sm hover:text-fg">
            <Icon name="chevronLeft" size={13} /> Products
          </Link>
        }
        title="Product"
      />
      <Card lit hero className="mx-auto max-w-xl">
        <EmptyState
          icon="products"
          title="Products are edited in Shopify"
          description="The admin shows the catalog read-only so prices and stock have one source of truth."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/products" className={buttonClass("secondary")}>
                Back to products
              </Link>
              <a href={shopifyAdminUrl("products", productId === "new" ? null : gid)} target="_blank" rel="noreferrer" className={buttonClass("inverse")}>
                Open in Shopify <Icon name="external" size={15} />
              </a>
            </div>
          }
        />
      </Card>
    </div>
  );
}
