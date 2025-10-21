/**
 * Utility functions for Shopify integration
 */

/**
 * Normalizes a variant ID to ensure it's a proper Shopify ProductVariant GID
 * @param variantId - The variant ID to normalize
 * @param productId - The product ID as fallback
 * @returns A properly formatted Shopify ProductVariant GID
 */
export function normalizeVariantId(variantId?: string, productId?: string): string {
    // If variantId is already a proper ProductVariant GID, return it
    if (variantId && variantId.startsWith('gid://shopify/ProductVariant/')) {
        return variantId;
    }

    // If variantId is a Product GID, convert to ProductVariant GID
    if (variantId && variantId.startsWith('gid://shopify/Product/')) {
        const numericId = variantId.split('/').pop();
        return `gid://shopify/ProductVariant/${numericId}`;
    }

    // If variantId is a numeric ID, convert to ProductVariant GID
    if (variantId && /^\d+$/.test(variantId)) {
        return `gid://shopify/ProductVariant/${variantId}`;
    }

    // If productId is a proper Product GID, extract the numeric part and create ProductVariant GID
    if (productId && productId.startsWith('gid://shopify/Product/')) {
        const numericId = productId.split('/').pop();
        return `gid://shopify/ProductVariant/${numericId}`;
    }

    // If productId is numeric, create ProductVariant GID
    if (productId && /^\d+$/.test(productId)) {
        return `gid://shopify/ProductVariant/${productId}`;
    }

    // Fallback: return the original variantId or productId
    return variantId || productId || '';
}

/**
 * Extracts the numeric ID from a Shopify GID
 * @param gid - The Shopify GID
 * @returns The numeric ID
 */
export function extractNumericId(gid: string): string {
    if (!gid) return '';

    // If it's already numeric, return as is
    if (/^\d+$/.test(gid)) {
        return gid;
    }

    // Extract numeric part from GID
    const parts = gid.split('/');
    return parts[parts.length - 1] || '';
}

/**
 * Validates if a variant ID is a proper Shopify ProductVariant GID
 * @param variantId - The variant ID to validate
 * @returns True if it's a valid Shopify ProductVariant GID
 */
export function isValidShopifyGID(variantId: string): boolean {
    return variantId.startsWith('gid://shopify/ProductVariant/');
}
