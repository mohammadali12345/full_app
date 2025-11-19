import { fetchProductById } from "@/api/shopify";
import { logger } from "@/utils/logger";
import { isValidShopifyGID } from "./shopify";

type VariantLike = {
  id?: string | null;
  availableForSale?: boolean | null;
};

export async function resolveVariantId(
  productId: string,
  candidateId?: string | null,
  fallbackVariants?: VariantLike[]
): Promise<string | null> {
  if (candidateId && isValidShopifyGID(candidateId)) {
    return candidateId;
  }

  if (fallbackVariants?.length) {
    const fallback = fallbackVariants.find(
      (variant) => variant?.id && isValidShopifyGID(String(variant.id))
    );
    if (fallback?.id) {
      return String(fallback.id);
    }
  }

  try {
    const response = await fetchProductById(productId);
    const product = response?.product ?? response?.data?.product ?? response;
    const variantEdges = product?.variants?.edges ?? [];

    for (const edge of variantEdges) {
      const variantId = edge?.node?.id;
      if (variantId && isValidShopifyGID(variantId)) {
        return variantId;
      }
    }

    const variantsArray = product?.variants ?? [];
    for (const variant of variantsArray) {
      const variantId = variant?.id;
      if (variantId && isValidShopifyGID(variantId)) {
        return variantId;
      }
    }
  } catch (error) {
    logger.error("[variantResolver] Failed to resolve variant ID", {
      productId,
      error,
    });
  }

  return null;
}


