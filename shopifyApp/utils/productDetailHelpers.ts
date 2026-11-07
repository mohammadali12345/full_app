/** Shopify default when a product has a single variant — hide as a fake "option". */
export function isPlaceholderTitleOption(opt: {
    name?: string;
    values?: string[] | null;
}): boolean {
    const name = (opt?.name ?? '').trim().toLowerCase();
    const vals = (opt?.values ?? []).map((v) => String(v).trim().toLowerCase());
    if (name !== 'title') return false;
    if (vals.length !== 1) return false;
    return vals[0] === 'default title' || vals[0] === 'title';
}

export function buildDefaultOptionSelection(product: any): Record<string, string> {
    if (!product?.options?.length) return {};
    const meaningful = product.options.filter((o: any) => !isPlaceholderTitleOption(o));
    // Start on a size that can be bought (the first one in the merchant's order), not a sold-out one.
    const nodes = (product.variants?.edges ?? []).map((e: any) => e?.node).filter(Boolean);
    const firstVar = nodes.find((n: any) => n?.availableForSale !== false) ?? nodes[0];
    const out: Record<string, string> = {};
    for (const opt of meaningful) {
        const so = firstVar?.selectedOptions?.find((x: { name: string }) => x.name === opt.name);
        out[opt.name] = so?.value ?? opt.values?.[0] ?? '';
    }
    return out;
}

export function variantMatchesNode(node: any, selected: Record<string, string>): boolean {
    const keys = Object.keys(selected);
    if (keys.length === 0) return true;
    const sos = node?.selectedOptions ?? [];
    for (const name of keys) {
        const row = sos.find((x: { name: string; value: string }) => x.name === name);
        if (!row || row.value !== selected[name]) return false;
    }
    return true;
}

/** Collection list API returns flat rows; carousel expects GraphQL-shaped nodes. */
export function normalizeRelatedCarouselItem(p: any) {
    if (p?.variants?.edges?.length && p?.images?.edges?.length) {
        return p;
    }
    const amt =
        typeof p.price === 'string'
            ? p.price.replace(/^\$/, '').trim()
            : String(p.price ?? '0');
    const compareAmt = p.compareAtPriceAmount ?? null;
    const img = p.imageUrl || p.image || 'https://via.placeholder.com/150';
    const vid = p.variantId;
    return {
        id: p.id,
        title: p.title,
        variants: {
            edges: [{
                node: {
                    id: vid,
                    price: { amount: p.priceAmount ?? amt, currencyCode: p.currencyCode ?? 'USD' },
                    compareAtPrice: compareAmt
                        ? { amount: compareAmt, currencyCode: p.currencyCode ?? 'USD' }
                        : null,
                },
            }],
        },
        images: { edges: [{ node: { url: img } }] },
    };
}

export function shuffleInPlace<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = arr[i]!;
        arr[i] = arr[j]!;
        arr[j] = t;
    }
    return arr;
}

export function nodesFromProductsResponse(res: any) {
    return (
        res?.data?.products?.edges?.map((e: any) => e.node) ??
        res?.products?.edges?.map((e: any) => e.node) ??
        []
    );
}
