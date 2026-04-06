import { View, Text, ScrollView, Image, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useRouter, useLocalSearchParams, usePathname } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { fetchProductById, fetchProducts, fetchProductsByHandle } from '../../api/shopify';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { addRecentlyViewed } from '../../hooks/useRecentlyViewed';
import { FontAwesome } from '@expo/vector-icons';
import { logger } from '@/utils/logger';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

/** Shopify default when a product has a single variant — hide as a fake "option". */
function isPlaceholderTitleOption(opt: { name?: string; values?: string[] | null }): boolean {
    const name = (opt?.name ?? '').trim().toLowerCase();
    const vals = (opt?.values ?? []).map((v) => String(v).trim().toLowerCase());
    if (name !== 'title') return false;
    if (vals.length !== 1) return false;
    return vals[0] === 'default title' || vals[0] === 'title';
}

function buildDefaultOptionSelection(product: any): Record<string, string> {
    if (!product?.options?.length) return {};
    const meaningful = product.options.filter((o: any) => !isPlaceholderTitleOption(o));
    const firstVar = product.variants?.edges?.[0]?.node;
    const out: Record<string, string> = {};
    for (const opt of meaningful) {
        const so = firstVar?.selectedOptions?.find((x: { name: string }) => x.name === opt.name);
        out[opt.name] = so?.value ?? opt.values?.[0] ?? '';
    }
    return out;
}

function variantMatchesNode(node: any, selected: Record<string, string>): boolean {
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
function normalizeRelatedCarouselItem(p: any) {
    if (p?.variants?.edges?.length && p?.images?.edges?.length) {
        return p;
    }
    const amt =
        typeof p.price === 'string'
            ? p.price.replace(/^\$/, '').trim()
            : String(p.price ?? '0');
    const img = p.imageUrl || p.image || 'https://via.placeholder.com/150';
    const vid = p.variantId;
    return {
        id: p.id,
        title: p.title,
        variants: {
            edges: [{ node: { id: vid, price: { amount: amt, currencyCode: 'USD' } } }],
        },
        images: { edges: [{ node: { url: img } }] },
    };
}

function shuffleInPlace<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = arr[i]!;
        arr[i] = arr[j]!;
        arr[j] = t;
    }
    return arr;
}

export default function ProductDetailsScreen() {
    const router = useRouter();
    const pathname = usePathname();
    const { id, from, returnTo, collectionHandle: collectionHandleParam } = useLocalSearchParams();
    const collectionHandleFromRoute = Array.isArray(collectionHandleParam)
        ? collectionHandleParam[0]
        : collectionHandleParam;
    const { addToCart } = useCart();
    const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

    const [product, setProduct] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [related, setRelated] = useState<any[]>([]);
    /** Collection used for “Our picks” so tapping a pick keeps the same collection context. */
    const [picksCollectionHandle, setPicksCollectionHandle] = useState<string | null>(null);
    const [quantity, setQuantity] = useState(1);
    const [showFullDesc, setShowFullDesc] = useState(false);
    const [optionOverrides, setOptionOverrides] = useState<Record<string, string>>({});


    useEffect(() => {
        if (id) {
            fetchProductById(id as string)
                .then((res) => {
                    // Handle both backend response format and direct Shopify response format
                    const fetchedProduct = res.data?.product || res.product;

                    if (!fetchedProduct) {
                        logger.error('No product found in response:', res);
                        setProduct(null);
                        return;
                    }

                    setProduct(fetchedProduct);

                    // Add to recently viewed
                    addRecentlyViewed(fetchedProduct);
                })
                .catch((err) => {
                    logger.error('Error fetching product:', err);
                    setProduct(null);
                })
                .finally(() => {
                    setLoading(false);
                });
        }
    }, [id]);

    useEffect(() => {
        setOptionOverrides({});
    }, [product?.id]);

    useEffect(() => {
        if (!product?.id) return;
        let cancelled = false;

        const nodesFromProducts = (res: any) =>
            res?.data?.products?.edges?.map((e: any) => e.node) ??
            res?.products?.edges?.map((e: any) => e.node) ??
            [];

        (async () => {
            try {
                const selfId = product.id;
                const edges = product.collections?.edges ?? [];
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
                            if (row?.id && row.id !== selfId) {
                                out.push(normalizeRelatedCarouselItem(row));
                            }
                        }
                    } catch {
                        /* fall through to catalog */
                    }
                }

                shuffleInPlace(out);

                if (out.length < 8) {
                    const broad = await fetchProducts({ limit: 50 });
                    const extras = nodesFromProducts(broad)
                        .filter((p: any) => p?.id && p.id !== selfId)
                        .map(normalizeRelatedCarouselItem)
                        .filter((p: any) => !out.some((o) => o.id === p.id));
                    shuffleInPlace(extras);
                    for (const p of extras) {
                        if (out.length >= 8) break;
                        out.push(p);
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
        return () => {
            cancelled = true;
        };
    }, [product, collectionHandleFromRoute]);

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
    const image = product?.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/300';
    const price = parseFloat(activeVariant?.price?.amount || '0.00');
    const currency = activeVariant?.price?.currencyCode || 'USD';
    const variantId = activeVariant?.id ?? null;

    return (
        <View style={{ flex: 1, backgroundColor: APP_SCREEN_BACKGROUND }}>

            {/* Main Content Card */}
            <View style={{
                flex: 1,
                backgroundColor: 'white',
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                marginTop: 50,
                paddingTop: 20
            }}>
                <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                    {/* Show UI immediately - don't block navigation */}
                    {/* Header with heart icon left and X close right */}
                    <View style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingHorizontal: 20,
                        marginBottom: 20
                    }}>
                        <TouchableOpacity
                            onPress={async () => {
                                if (!product) return;
                                try {
                                    if (isInWishlist(product.id)) {
                                        await removeFromWishlist(product.id);
                                        Alert.alert('Success', 'Removed from Wishlist');
                                    } else {
                                        await addToWishlist({
                                            productGid: product.id,
                                            title: product.title,
                                            price: `$${price.toFixed(2)}`,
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
                            }}
                            disabled={!product}
                            style={{
                                padding: 15,
                                borderRadius: 25,
                                backgroundColor: 'rgba(255, 255, 255, 0.9)'
                            }}
                            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                            activeOpacity={0.7}
                        >
                            <FontAwesome
                                name={product && isInWishlist(product.id) ? "heart" : "heart-o"}
                                size={24}
                                color={product && isInWishlist(product.id) ? "#ef4444" : "#666"}
                            />
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => {
                                // Check returnTo parameter first (most reliable)
                                const returnToParam = Array.isArray(returnTo) ? returnTo[0] : returnTo;

                                if (returnToParam && returnToParam !== pathname && returnToParam.startsWith('/')) {
                                    // Navigate to the exact previous route
                                    router.push(returnToParam as any);
                                } else if (router.canGoBack()) {
                                    // Fallback: try router.back()
                                    router.back();
                                } else {
                                    // Last resort: use 'from' parameter
                                    const fromParam = Array.isArray(from) ? from[0] : from;

                                    if (fromParam === 'collection') {
                                        router.push('/(tabs)/categories');
                                    } else if (fromParam === 'search') {
                                        router.push('/search');
                                    } else if (fromParam === 'wishlist') {
                                        router.push('/(tabs)/wishlist');
                                    } else if (fromParam === 'home') {
                                        router.push('/(tabs)/');
                                    } else if (fromParam === 'product-list') {
                                        router.push('/(tabs)/categories');
                                    } else if (fromParam === 'product-details') {
                                        // If coming from another product detail, go to home
                                        router.push('/(tabs)/');
                                    } else {
                                        router.push('/(tabs)/');
                                    }
                                }
                            }}
                            style={{
                                padding: 15,
                                borderRadius: 25,
                                backgroundColor: 'rgba(255, 255, 255, 0.9)'
                            }}
                            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                            activeOpacity={0.7}
                        >
                            <FontAwesome name="times" size={24} color="#666" />
                        </TouchableOpacity>
                    </View>

                    {/* Product Image */}
                    <View style={{ alignItems: 'center', marginBottom: 20 }}>
                        {loading ? (
                            <View style={{ width: 250, height: 250, borderRadius: 15, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' }}>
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

                    {/* Product Info */}
                    <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
                        {loading ? (
                            <>
                                <View style={{ height: 28, backgroundColor: '#f0f0f0', borderRadius: 4, marginBottom: 8, width: '80%' }} />
                                <View style={{ height: 24, backgroundColor: '#f0f0f0', borderRadius: 4, marginBottom: 12, width: '40%' }} />
                            </>
                        ) : product ? (
                            <>
                                <Text style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 8, color: '#000' }}>
                                    {product.title}
                                </Text>

                                <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#000', marginBottom: 12 }}>
                                    ${price.toFixed(2)} {currency}
                                </Text>
                            </>
                        ) : (
                            <Text style={{ fontSize: 16, color: '#666', textAlign: 'center', marginTop: 20 }}>
                                No Product Found
                            </Text>
                        )}

                        {/* Description */}
                        {!loading && product?.description && (
                            <View style={{ marginBottom: 16 }}>
                                <Text style={{ fontSize: 14, color: '#666', lineHeight: 20 }}>
                                    {showFullDesc ? product.description : product.description.substring(0, 150)}
                                    {product.description.length > 150 && !showFullDesc && '...'}
                                </Text>
                                {product.description.length > 150 && (
                                    <TouchableOpacity onPress={() => setShowFullDesc(!showFullDesc)}>
                                        <Text style={{ color: '#007AFF', marginTop: 4 }}>
                                            {showFullDesc ? 'Show Less' : 'Show More'}
                                        </Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}

                        {/* Variant options (Shopify real options; hides default Title / Default Title) */}
                        {!loading && meaningfulProductOptions.length > 0 && (
                            <View style={{ marginBottom: 16 }}>
                                {meaningfulProductOptions.map((opt: any) => (
                                    <View
                                        key={opt.id ?? opt.name}
                                        style={{ marginBottom: 14 }}
                                    >
                                        <Text
                                            style={{
                                                fontSize: 14,
                                                fontWeight: '600',
                                                marginBottom: 8,
                                                color: '#000',
                                            }}
                                        >
                                            {opt.name}
                                        </Text>
                                        <ScrollView
                                            horizontal
                                            showsHorizontalScrollIndicator={false}
                                        >
                                            {(opt.values ?? []).map((val: string) => {
                                                const selected =
                                                    selectedOptionsByName[opt.name] === val;
                                                return (
                                                    <TouchableOpacity
                                                        key={`${opt.name}:${val}`}
                                                        onPress={() =>
                                                            setOptionOverrides((prev) => ({
                                                                ...prev,
                                                                [opt.name]: val,
                                                            }))
                                                        }
                                                        style={{
                                                            paddingHorizontal: 16,
                                                            paddingVertical: 8,
                                                            borderRadius: 20,
                                                            backgroundColor: selected
                                                                ? '#000'
                                                                : '#f0f0f0',
                                                            marginRight: 8,
                                                        }}
                                                    >
                                                        <Text
                                                            style={{
                                                                color: selected ? 'white' : '#000',
                                                                fontSize: 14,
                                                                fontWeight: '500',
                                                            }}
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
                        )}
                    </View>

                    {/* Related Products */}
                    {!loading && related.length > 0 && (
                        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
                            <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 16, color: '#000' }}>
                                Our Picks for You
                            </Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                {related.map((item) => {
                                    const itemPrice = item.variants?.edges?.[0]?.node?.price?.amount || '0.00';
                                    const img = item.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/150';

                                    return (
                                        <TouchableOpacity
                                            key={item.id}
                                            onPress={() => {
                                                // When navigating from "our picks", preserve the original returnTo
                                                // If current page came from somewhere, use that returnTo
                                                // Otherwise, use current pathname so X goes back to this product
                                                const currentReturnTo = Array.isArray(returnTo) ? returnTo[0] : returnTo;
                                                const originalReturnTo = currentReturnTo && currentReturnTo !== pathname
                                                    ? currentReturnTo  // Use original returnTo if valid
                                                    : pathname;  // Otherwise return to current product page

                                                router.push({
                                                    pathname: '/(tabs)/product-details',
                                                    params: {
                                                        id: item.id,
                                                        from: 'product-details',
                                                        returnTo: originalReturnTo,
                                                        ...(picksCollectionHandle
                                                            ? { collectionHandle: picksCollectionHandle }
                                                            : {}),
                                                    },
                                                });
                                            }}
                                            style={{ marginRight: 12, width: 150 }}
                                        >
                                            <View style={{ backgroundColor: 'white', borderRadius: 12, padding: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 }}>
                                                <View style={{ position: 'relative', marginBottom: 8 }}>
                                                    <Image
                                                        source={{ uri: img }}
                                                        style={{ width: '100%', height: 120, borderRadius: 8 }}
                                                        resizeMode="cover"
                                                    />
                                                    <TouchableOpacity
                                                        onPress={async () => {
                                                            try {
                                                                if (isInWishlist(item.id)) {
                                                                    await removeFromWishlist(item.id);
                                                                    Alert.alert('Success', 'Removed from Wishlist');
                                                                } else {
                                                                    await addToWishlist({
                                                                        productGid: item.id,
                                                                        title: item.title,
                                                                        price: `$${parseFloat(itemPrice).toFixed(2)}`,
                                                                        imageUrl: img,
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
                                                        }}
                                                        style={{
                                                            position: 'absolute',
                                                            top: 5,
                                                            left: 5,
                                                            backgroundColor: 'white',
                                                            borderRadius: 15,
                                                            width: 30,
                                                            height: 30,
                                                            justifyContent: 'center',
                                                            alignItems: 'center'
                                                        }}
                                                    >
                                                        <FontAwesome
                                                            name={isInWishlist(item.id) ? "heart" : "heart-o"}
                                                            size={14}
                                                            color="#ef4444"
                                                        />
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        onPress={() => {
                                                            const relatedVariant =
                                                                item.variants?.edges?.[0]?.node;
                                                            const relatedVariantId =
                                                                relatedVariant?.id ?? item.variantId ?? null;

                                                            if (!relatedVariantId) {
                                                                Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                                                                return;
                                                            }

                                                            addToCart({
                                                                id: item.id,
                                                                title: item.title,
                                                                price: `$${parseFloat(itemPrice).toFixed(2)}`,
                                                                imageUrl: img,
                                                                quantity: 1,
                                                                variantId: relatedVariantId,
                                                            });
                                                            Alert.alert('Success', 'Item added to cart');
                                                        }}
                                                        style={{
                                                            position: 'absolute',
                                                            top: 5,
                                                            right: 5,
                                                            backgroundColor: 'white',
                                                            borderRadius: 15,
                                                            width: 30,
                                                            height: 30,
                                                            justifyContent: 'center',
                                                            alignItems: 'center'
                                                        }}
                                                    >
                                                        <FontAwesome name="shopping-cart" size={14} color="#000" />
                                                    </TouchableOpacity>
                                                </View>
                                                <Text style={{ fontSize: 12, fontWeight: '500', color: '#000', marginBottom: 4 }} numberOfLines={2}>
                                                    {item.title}
                                                </Text>
                                                <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#000' }}>
                                                    ${parseFloat(itemPrice).toFixed(2)}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>
                    )}
                </ScrollView>

                {/* Add to Cart Button */}
                {!loading && product && (
                    <View style={{ padding: 20, backgroundColor: 'white', borderTopWidth: 1, borderTopColor: '#f0f0f0' }}>
                        <TouchableOpacity
                            onPress={() => {
                                if (!variantId) {
                                    Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                                    return;
                                }
                                addToCart({
                                    id: product.id,
                                    title: product.title,
                                    price: `$${price.toFixed(2)}`,
                                    imageUrl: image,
                                    quantity: quantity,
                                    variantId,
                                });
                                Alert.alert('Success', 'Item added to cart');
                            }}
                            style={{
                                backgroundColor: '#000',
                                paddingVertical: 16,
                                borderRadius: 12,
                                alignItems: 'center'
                            }}
                        >
                            <Text style={{ color: 'white', fontSize: 16, fontWeight: 'bold' }}>
                                Add to Cart - ${(price * quantity).toFixed(2)}
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>
        </View>
    );
}