/**
 * Utility functions for Shopify integration
 */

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
