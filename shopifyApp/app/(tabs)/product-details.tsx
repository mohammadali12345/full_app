import { isOptionValuePurchasable } from '@/utils/variantPricing';
import {
    View,
    Text,
    ScrollView,
    Image,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    StyleSheet,
    Platform,
    InteractionManager,
} from 'react-native';
import { useRouter, useLocalSearchParams, usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchProductById, fetchProducts, fetchProductsByHandle } from '../../api/shopify';
import { ENV } from '@/config/env';
import { endpoints } from '@/config/endpoints';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { addRecentlyViewed } from '../../hooks/useRecentlyViewed';
import { FontAwesome } from '@expo/vector-icons';
import { logger } from '@/utils/logger';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import {
    buildDefaultOptionSelection,
    isPlaceholderTitleOption,
    normalizeRelatedCarouselItem,
    nodesFromProductsResponse,
    shuffleInPlace,
    variantMatchesNode,
} from '@/utils/productDetailHelpers';
import { PdpRelatedCard, type PdpRelatedItem } from '@/components/product-detail/PdpRelatedCard';
import { ProductPriceDisplay } from '@/components/ProductPriceDisplay';
import { formatMoney } from '@/utils/money';

const PDP_TEXT = '#111827';
const PDP_MUTED = '#6B7280';

const pdpStyles = StyleSheet.create({
    headerActionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        marginBottom: 16,
    },
    productTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: PDP_TEXT,
        letterSpacing: Platform.OS === 'ios' ? -0.35 : 0,
        lineHeight: 30,
        marginBottom: 10,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    productPriceRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 16,
    },
    productPriceAmount: {
        fontSize: 22,
        fontWeight: '600',
        color: PDP_TEXT,
        letterSpacing: Platform.OS === 'ios' ? -0.25 : 0,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    productPriceCurrency: {
        fontSize: 15,
        fontWeight: '500',
        color: PDP_MUTED,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    bodyText: {
        fontSize: 15,
        lineHeight: 24,
        color: PDP_MUTED,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    optionSectionLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: PDP_MUTED,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        marginBottom: 10,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    optionChipLabel: {
        fontSize: 14,
        fontWeight: '500',
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    linkText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#2563EB',
        marginTop: 6,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    ctaLabel: {
        color: 'white',
        fontSize: 16,
        fontWeight: '600',
        letterSpacing: 0.2,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    picksHeading: {
        fontSize: 17,
        fontWeight: '700',
        marginBottom: 16,
        color: PDP_TEXT,
        letterSpacing: Platform.OS === 'ios' ? -0.2 : 0,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
});

function firstParam(v: string | string[] | undefined) {
    if (v == null) return undefined;
    return Array.isArray(v) ? v[0] : v;
}

/** Single route `id` segment (Shopify product GID or numeric id), with optional URI decoding. */
function productIdFromRouteParam(id: string | string[] | undefined): string | undefined {
    if (id == null) return undefined;
    const raw = (Array.isArray(id) ? id[0] : id)?.trim();
    if (!raw) return undefined;
    try {
        if (raw.includes('%')) return decodeURIComponent(raw);
    } catch {
        /* keep raw */
    }
    return raw;
}

/** Align with backend `normalizeProductIdParam`: GID as-is, or numeric → Product GID. */
function normalizeProductIdForFetch(routeId: string): string {
    if (routeId.startsWith('gid://shopify/Product/')) return routeId;
    if (/^\d+$/.test(routeId)) return `gid://shopify/Product/${routeId}`;
    return routeId;
}

function toPdpRelatedItem(raw: any): PdpRelatedItem {
    const node = raw?.variants?.edges?.[0]?.node;
    const img = raw?.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/150';
    return {
        id: raw.id,
        title: raw.title ?? '',
        imageUrl: img,
        priceAmount: String(node?.price?.amount ?? '0'),
        compareAtPriceAmount: node?.compareAtPrice?.amount ?? null,
        variantId: node?.id ?? raw.variantId ?? null,
    };
}

export default function ProductDetailsScreen() {
    const router = useRouter();
    const pathname = usePathname();
    const {
        id,
        from,
        returnTo,
        returnSection,
        returnTitle,
        collectionHandle: collectionHandleParam,
    } = useLocalSearchParams();

    const collectionHandleFromRoute = firstParam(collectionHandleParam as string | string[] | undefined);

    const { addToCart } = useCart();
    const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

    const [product, setProduct] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [related, setRelated] = useState<any[]>([]);
    const [picksCollectionHandle, setPicksCollectionHandle] = useState<string | null>(null);
    const [quantity] = useState(1);
    const [showFullDesc, setShowFullDesc] = useState(false);
    const [optionOverrides, setOptionOverrides] = useState<Record<string, string>>({});

    const routeIdRaw = productIdFromRouteParam(id);
    const productId = routeIdRaw ? normalizeProductIdForFetch(routeIdRaw) : undefined;
    const productRef = useRef(product);
    productRef.current = product;

    useEffect(() => {
        if (!productId) return;

        const paramsSnapshot = {
            id,
            from,
            returnTo,
            returnSection,
            returnTitle,
            collectionHandle: collectionHandleParam,
        };
        const requestUrl = `${ENV.API_URL}${endpoints.shopify.productById(encodeURIComponent(productId))}`;

        console.log('[product-details] route params (raw)', JSON.stringify(paramsSnapshot));
        console.log('[product-details] id from route (decoded first segment)', routeIdRaw ?? '(none)');
        console.log('[product-details] productId used for fetch (after normalize)', productId);
        console.log('[product-details] GET (Shopify proxy)', requestUrl);
        console.log(
            '[product-details] note: PDP expects Shopify product GID in `id`, not storefront handle; handle is only used for related picks.'
        );

        setLoading(true);
        setProduct(null);
        setRelated([]);
        setPicksCollectionHandle(null);

        let cancelled = false;
        fetchProductById(productId)
            .then((res) => {
                if (cancelled) return;
                const topKeys = res && typeof res === 'object' ? Object.keys(res as object) : [];
                const fromData = (res as { data?: { product?: unknown } })?.data?.product;
                const fromRoot = (res as { product?: unknown })?.product;
                console.log('[product-details] response top-level keys', topKeys);
                console.log('[product-details] res.data?.product present?', fromData != null);
                console.log('[product-details] res.product present?', fromRoot != null);

                const fetchedProduct = fromData ?? fromRoot;
                if (!fetchedProduct) {
                    console.log(
                        '[product-details] empty product — backend likely returned { product: null } (Storefront has no product for this id: draft, wrong sales channel, or id not in this shop). Full JSON (truncated):',
                        JSON.stringify(res)?.slice(0, 800)
                    );
                    logger.error('No product found in response:', res);
                    setProduct(null);
                    return;
                }
                console.log('[product-details] product loaded', (fetchedProduct as { id?: string })?.id);
                setProduct(fetchedProduct);
                addRecentlyViewed(fetchedProduct);
            })
            .catch((err) => {
                if (!cancelled) {
                    const e = err as { message?: string; status?: number; details?: unknown };
                    console.log('[product-details] fetch error', {
                        message: e?.message,
                        status: e?.status,
                        details: e?.details,
                    });
                    logger.error('Error fetching product:', err);
                    setProduct(null);
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [productId]);

    useEffect(() => {
        setOptionOverrides({});
    }, [product?.id]);

    useEffect(() => {
        const pid = product?.id;
        if (!pid) return;

        let cancelled = false;

        const task = InteractionManager.runAfterInteractions(() => {
            const p = productRef.current;
            if (!p || p.id !== pid || cancelled) return;

            (async () => {
                try {
                    const edges = p.collections?.edges ?? [];
                    const handles: string[] = edges
                        .map((e: any) => e?.node?.handle)
                        .filter((h: unknown): h is string => typeof h === 'string' && h.length > 0);

                    const skipHandles = new Set(['all']);
                    const pool = handles.filter((h) => !skipHandles.has(h.toLowerCase()));
                    const pickFrom = pool.length > 0 ? pool : handles;

                    let chosenHandle: string | null = null;
                    if (
                        collectionHandleFromRoute &&
                        pickFrom.includes(collectionHandleFromRoute)
                    ) {
                        chosenHandle = collectionHandleFromRoute;
                    } else if (pickFrom.length > 0) {
                        chosenHandle = pickFrom[Math.floor(Math.random() * pickFrom.length)] ?? null;
                    }

                    const out: any[] = [];

                    if (chosenHandle) {
                        try {
                            const raw = await fetchProductsByHandle(chosenHandle);
                            const arr = Array.isArray(raw) ? raw : [];
                            for (const row of arr) {
                                if (row?.id && row.id !== pid) {
                                    out.push(normalizeRelatedCarouselItem(row));
                                }
                            }
                        } catch {
                            /* fall through */
                        }
                    }

                    shuffleInPlace(out);

                    if (out.length < 8) {
                        const broad = await fetchProducts({ limit: 50 });
                        const extras = nodesFromProductsResponse(broad)
                            .filter((item: any) => item?.id && item.id !== pid)
                            .map(normalizeRelatedCarouselItem)
                            .filter((item: any) => !out.some((o) => o.id === item.id));
                        shuffleInPlace(extras);
                        for (const x of extras) {
                            if (out.length >= 8) break;
                            out.push(x);
                        }
                    }

                    shuffleInPlace(out);

                    if (!cancelled) {
                        setPicksCollectionHandle(chosenHandle);
                        setRelated(out.slice(0, 8));
                    }
                } catch (err) {
                    logger.warn('[product-details] Related products failed:', err);
                    if (!cancelled) {
                        setPicksCollectionHandle(null);
                        setRelated([]);
                    }
                }
            })();
        });

        return () => {
            cancelled = true;
            const c = (task as { cancel?: () => void })?.cancel;
            if (typeof c === 'function') c();
        };
    }, [product?.id, collectionHandleFromRoute]);

    const meaningfulProductOptions = useMemo(
        () => (product?.options ?? []).filter((o: any) => !isPlaceholderTitleOption(o)),
        [product?.options]
    );

    const baseOptionSelection = useMemo(() => buildDefaultOptionSelection(product), [product]);

    const selectedOptionsByName = useMemo(
        () => ({ ...baseOptionSelection, ...optionOverrides }),
        [baseOptionSelection, optionOverrides]
    );

    const activeVariantEdge = useMemo(() => {
        const edges = product?.variants?.edges ?? [];
        if (!edges.length) return undefined;
        if (meaningfulProductOptions.length === 0) return edges[0];
        const idx = edges.findIndex((e: any) => variantMatchesNode(e.node, selectedOptionsByName));
        return idx >= 0 ? edges[idx] : edges[0];
    }, [product?.variants?.edges, meaningfulProductOptions, selectedOptionsByName]);

    const activeVariant = activeVariantEdge?.node;
    const variantNodes = useMemo(
        () => (product?.variants?.edges ?? []).map((e: any) => e?.node).filter(Boolean),
        [product?.variants?.edges]
    );
    // Sold-out sizes can be viewed but never added.
    const activeAvailable = Boolean(activeVariant) && activeVariant?.availableForSale !== false;
    const image = product?.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/300';
    const price = parseFloat(activeVariant?.price?.amount || '0.00');
    const currency = activeVariant?.price?.currencyCode || 'USD';
    const compareAtPriceAmount = activeVariant?.compareAtPrice?.amount ?? null;
    const variantId = activeVariant?.id ?? null;

    const relatedItems = useMemo(() => related.map(toPdpRelatedItem), [related]);

    const relatedById = useMemo(() => {
        const m = new Map<string, any>();
        for (const r of related) m.set(r.id, r);
        return m;
    }, [related]);

    const handleClose = useCallback(() => {
        const returnToParam = firstParam(returnTo as string | string[] | undefined);
        const fromParam = firstParam(from as string | string[] | undefined);
        const sectionBack = firstParam(returnSection as string | string[] | undefined);
        const titleBack = firstParam(returnTitle as string | string[] | undefined);

        if (fromParam === 'notification') {
            router.replace('/' as any);
            return;
        }

        if (fromParam === 'product-details' && router.canGoBack()) {
            router.back();
            return;
        }

        if (fromParam === 'product-list' && sectionBack) {
            router.replace({
                pathname: '/(tabs)/product-list',
                params: {
                    section: sectionBack,
                    ...(titleBack ? { title: titleBack } : {}),
                },
            } as any);
            return;
        }

        if (
            returnToParam &&
            typeof returnToParam === 'string' &&
            returnToParam.startsWith('/') &&
            !returnToParam.includes('/(')
        ) {
            router.replace(returnToParam as any);
            return;
        }

        if (router.canGoBack()) {
            router.back();
            return;
        }

        if (fromParam === 'collection') {
            router.replace('/(tabs)/categories' as any);
        } else if (fromParam === 'search') {
            router.replace('/search' as any);
        } else if (fromParam === 'wishlist') {
            router.replace('/(tabs)/wishlist' as any);
        } else if (fromParam === 'home') {
            router.replace('/' as any);
        } else if (fromParam === 'product-list') {
            router.replace('/(tabs)/categories' as any);
        } else if (fromParam === 'product-details') {
            router.replace('/' as any);
        } else {
            router.replace('/' as any);
        }
    }, [router, returnTo, from, returnSection, returnTitle]);

    const handleMainWishlist = useCallback(async () => {
        if (!product) return;
        try {
            if (isInWishlist(product.id)) {
                await removeFromWishlist(product.id);
                Alert.alert('Success', 'Removed from Wishlist');
            } else {
                await addToWishlist({
                    productGid: product.id,
                    title: product.title,
                    price: formatMoney(price, currency),
                    imageUrl: image,
                });
                Alert.alert('Success', 'Added to Wishlist');
            }
        } catch (error: any) {
            if (error?.message === 'auth_required') {
                Alert.alert('Login Required', 'Please sign in to use wishlist');
                router.push('/login');
                return;
            }
            logger.error('Wishlist error:', error);
            Alert.alert('Error', 'Failed to update wishlist');
        }
    }, [product, isInWishlist, removeFromWishlist, addToWishlist, price, image, router]);

    const handleOpenRelated = useCallback(
        (targetId: string) => {
            const currentReturnTo = firstParam(returnTo as string | string[] | undefined);
            const originalReturnTo =
                currentReturnTo && currentReturnTo !== pathname ? currentReturnTo : pathname;

            router.push({
                pathname: '/(tabs)/product-details',
                params: {
                    id: targetId,
                    from: 'product-details',
                    returnTo: originalReturnTo,
                    ...(picksCollectionHandle ? { collectionHandle: picksCollectionHandle } : {}),
                },
            });
        },
        [returnTo, pathname, picksCollectionHandle, router]
    );

    const handleRelatedWishlist = useCallback(
        async (targetId: string) => {
            const raw = relatedById.get(targetId);
            if (!raw) return;
            const row = toPdpRelatedItem(raw);
            try {
                if (isInWishlist(targetId)) {
                    await removeFromWishlist(targetId);
                    Alert.alert('Success', 'Removed from Wishlist');
                } else {
                    await addToWishlist({
                        productGid: targetId,
                        title: row.title,
                        price: formatMoney(row.priceAmount, 'USD'),
                        imageUrl: row.imageUrl,
                    });
                    Alert.alert('Success', 'Added to Wishlist');
                }
            } catch (error: any) {
                if (error?.message === 'auth_required') {
                    Alert.alert('Login Required', 'Please sign in to use wishlist');
                    router.push('/login');
                    return;
                }
                logger.error('Wishlist error:', error);
                Alert.alert('Error', 'Failed to update wishlist');
            }
        },
        [relatedById, isInWishlist, removeFromWishlist, addToWishlist, router]
    );

    const handleRelatedAddToCart = useCallback(
        (item: PdpRelatedItem) => {
            if (!item.variantId) {
                Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                return;
            }
            addToCart({
                id: item.id,
                title: item.title,
                price: formatMoney(item.priceAmount, 'USD'),
                imageUrl: item.imageUrl,
                quantity: 1,
                variantId: item.variantId,
            });
            Alert.alert('Success', 'Item added to cart');
        },
        [addToCart]
    );

    const handleAddToCartMain = useCallback(() => {
        if (!product || !variantId) {
            Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
            return;
        }
        if (!activeAvailable) {
            Alert.alert('Sold out', 'This size is sold out. Please choose another size.');
            return;
        }
        addToCart({
            id: product.id,
            title: product.title,
            price: formatMoney(price, currency),
            imageUrl: image,
            quantity,
            variantId,
        });
        Alert.alert('Success', 'Item added to cart');
    }, [product, variantId, activeAvailable, price, image, quantity, addToCart]);

    const inWishlistMain = !!(product && isInWishlist(product.id));

    return (
        <View style={{ flex: 1, backgroundColor: APP_SCREEN_BACKGROUND }}>
            <View
                style={{
                    flex: 1,
                    backgroundColor: 'white',
                    borderTopLeftRadius: 20,
                    borderTopRightRadius: 20,
                    marginTop: 50,
                    paddingTop: 20,
                }}
            >
                <ScrollView
                    style={{ flex: 1 }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    removeClippedSubviews={Platform.OS === 'android'}
                >
                    <View style={pdpStyles.headerActionsRow}>
                        <TouchableOpacity
                            onPress={handleMainWishlist}
                            disabled={!product}
                            activeOpacity={0.65}
                            hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
                            accessibilityRole="button"
                            accessibilityLabel={
                                inWishlistMain ? 'Remove from wishlist' : 'Add to wishlist'
                            }
                        >
                            <FontAwesome
                                name={inWishlistMain ? 'heart' : 'heart-o'}
                                size={28}
                                color={inWishlistMain ? '#EF4444' : PDP_TEXT}
                            />
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={handleClose}
                            activeOpacity={0.65}
                            hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                        >
                            <FontAwesome name="times" size={28} color={PDP_MUTED} />
                        </TouchableOpacity>
                    </View>

                    <View style={{ alignItems: 'center', marginBottom: 20 }}>
                        {loading ? (
                            <View
                                style={{
                                    width: 250,
                                    height: 250,
                                    borderRadius: 15,
                                    backgroundColor: '#f0f0f0',
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                }}
                            >
                                <ActivityIndicator size="large" color="#000" />
                            </View>
                        ) : (
                            <Image
                                source={{ uri: image }}
                                style={{ width: 250, height: 250, borderRadius: 15 }}
                                resizeMode="cover"
                            />
                        )}
                    </View>

                    <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
                        {loading ? (
                            <>
                                <View
                                    style={{
                                        height: 30,
                                        backgroundColor: '#f0f0f0',
                                        borderRadius: 4,
                                        marginBottom: 10,
                                        width: '80%',
                                    }}
                                />
                                <View
                                    style={{
                                        height: 22,
                                        backgroundColor: '#f0f0f0',
                                        borderRadius: 4,
                                        marginBottom: 16,
                                        width: '40%',
                                    }}
                                />
                            </>
                        ) : product ? (
                            <>
                                <Text style={pdpStyles.productTitle}>{product.title}</Text>
                                <View style={pdpStyles.productPriceRow}>
                                    <ProductPriceDisplay
                                        size="lg"
                                        priceAmount={activeVariant?.price?.amount}
                                        compareAtPriceAmount={compareAtPriceAmount}
                                        currencyCode={currency}
                                    />
                                    {currency !== 'USD' ? (
                                        <Text style={pdpStyles.productPriceCurrency}>{currency}</Text>
                                    ) : null}
                                </View>
                            </>
                        ) : (
                            <Text style={[pdpStyles.bodyText, { textAlign: 'center', marginTop: 20 }]}>
                                No Product Found
                            </Text>
                        )}

                        {!loading && product?.description ? (
                            <View style={{ marginBottom: 16 }}>
                                <Text style={pdpStyles.bodyText}>
                                    {showFullDesc
                                        ? product.description
                                        : product.description.substring(0, 150)}
                                    {product.description.length > 150 && !showFullDesc ? '...' : null}
                                </Text>
                                {product.description.length > 150 ? (
                                    <TouchableOpacity onPress={() => setShowFullDesc((v) => !v)}>
                                        <Text style={pdpStyles.linkText}>
                                            {showFullDesc ? 'Show less' : 'Show more'}
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        ) : null}

                        {!loading && meaningfulProductOptions.length > 0 ? (
                            <View style={{ marginBottom: 16 }}>
                                {meaningfulProductOptions.map((opt: any) => (
                                    <View key={opt.id ?? opt.name} style={{ marginBottom: 14 }}>
                                        <Text style={pdpStyles.optionSectionLabel}>{opt.name}</Text>
                                        <ScrollView
                                            horizontal
                                            showsHorizontalScrollIndicator={false}
                                            nestedScrollEnabled
                                        >
                                            {(opt.values ?? []).map((val: string) => {
                                                const selected =
                                                    selectedOptionsByName[opt.name] === val;
                                                const purchasable = isOptionValuePurchasable(
                                                    variantNodes,
                                                    selectedOptionsByName,
                                                    opt.name,
                                                    val
                                                );
                                                return (
                                                    <TouchableOpacity
                                                        key={`${opt.name}:${val}`}
                                                        onPress={() =>
                                                            setOptionOverrides((prev) => ({
                                                                ...prev,
                                                                [opt.name]: val,
                                                            }))
                                                        }
                                                        accessibilityRole="button"
                                                        accessibilityState={{ selected }}
                                                        accessibilityLabel={purchasable ? val : `${val}, sold out`}
                                                        style={{
                                                            paddingHorizontal: 16,
                                                            paddingVertical: 8,
                                                            borderRadius: 20,
                                                            backgroundColor: selected
                                                                ? purchasable
                                                                    ? '#000'
                                                                    : '#6B7280'
                                                                : '#f0f0f0',
                                                            borderWidth: purchasable ? 0 : 1,
                                                            borderStyle: 'dashed',
                                                            borderColor: '#9CA3AF',
                                                            marginRight: 8,
                                                        }}
                                                    >
                                                        <Text
                                                            style={[
                                                                pdpStyles.optionChipLabel,
                                                                {
                                                                    color: selected
                                                                        ? 'white'
                                                                        : purchasable
                                                                            ? PDP_TEXT
                                                                            : '#9CA3AF',
                                                                    textDecorationLine: purchasable
                                                                        ? 'none'
                                                                        : 'line-through',
                                                                },
                                                            ]}
                                                        >
                                                            {val}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </ScrollView>
                                    </View>
                                ))}
                            </View>
                        ) : null}
                    </View>

                    {!loading && relatedItems.length > 0 ? (
                        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
                            <Text style={pdpStyles.picksHeading}>Our Picks for You</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                {relatedItems.map((item) => (
                                    <PdpRelatedCard
                                        key={item.id}
                                        item={item}
                                        wishlisted={isInWishlist(item.id)}
                                        onOpen={handleOpenRelated}
                                        onWishlist={handleRelatedWishlist}
                                        onAddToCart={handleRelatedAddToCart}
                                    />
                                ))}
                            </ScrollView>
                        </View>
                    ) : null}
                </ScrollView>

                {!loading && product ? (
                    <View
                        style={{
                            padding: 20,
                            backgroundColor: 'white',
                            borderTopWidth: 1,
                            borderTopColor: '#f0f0f0',
                        }}
                    >
                        <TouchableOpacity
                            onPress={handleAddToCartMain}
                            disabled={!activeAvailable}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: !activeAvailable }}
                            style={{
                                backgroundColor: activeAvailable ? '#000' : '#9CA3AF',
                                paddingVertical: 16,
                                borderRadius: 12,
                                alignItems: 'center',
                            }}
                        >
                            <Text style={pdpStyles.ctaLabel}>
                                {activeAvailable
                                    ? `Add to Cart - ${formatMoney(price * quantity, currency)}`
                                    : 'Sold out - choose another size'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </View>
        </View>
    );
}
