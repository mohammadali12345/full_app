import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Image,
    Alert,
    RefreshControl,
    StyleSheet,
    Platform,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter, usePathname } from 'expo-router';
import { decideQuickAdd } from '@/utils/variantPricing';
import { useAuth } from '@/hooks/useAuth';
import { useWishlist } from '@/context/WishlistContext';
import { useCart } from '@/context/CartContext';
import { EmptyWishlist } from '@/components/EmptyStates';
import { fetchProductById } from '../../api/shopify';
import { logger } from '@/utils/logger';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import { ProductPriceDisplay } from '@/components/ProductPriceDisplay';
import { formatMoney } from '@/utils/money';

interface WishlistItem {
    id: string;
    productGid: string;
    title?: string;
    imageUrl?: string;
    price?: string;
    currencyCode?: string;
    availableForSale?: boolean;
    addedAt: string;
}

const THUMB = 80;
const PAD = 16;

const wl = StyleSheet.create({
    root: { flex: 1, backgroundColor: APP_SCREEN_BACKGROUND },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: APP_SCREEN_BACKGROUND },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: PAD,
        paddingTop: 48,
        paddingBottom: 16,
    },
    headerTitle: { fontSize: 20, fontWeight: '800', color: '#111' },
    headerCount: { fontSize: 15, color: '#6B7280' },
    scroll: { flex: 1, paddingHorizontal: PAD, paddingBottom: 100 },
    card: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: PAD,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        position: 'relative',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.06,
                shadowRadius: 4,
            },
            android: { elevation: 2 },
        }),
    },
    removeBtn: {
        position: 'absolute',
        top: 12,
        right: 12,
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F3F4F6',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
    },
    row: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12, paddingRight: 36 },
    info: { flex: 1, minWidth: 0 },
    title: { fontSize: 17, fontWeight: '700', color: '#111', marginBottom: 8 },
    price: { fontSize: 16, fontWeight: '600', color: '#4B5563', marginBottom: 4 },
    date: { fontSize: 13, color: '#9CA3AF' },
    oosBadge: {
        alignSelf: 'flex-start',
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        marginBottom: 6,
    },
    oosText: { color: '#DC2626', fontSize: 12, fontWeight: '700' },
    cta: {
        marginTop: 4,
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
        alignItems: 'center',
    },
    ctaOn: { backgroundColor: '#111' },
    ctaOff: { backgroundColor: '#D1D5DB' },
    ctaText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});

export default function WishlistScreen() {
    const router = useRouter();
    const pathname = usePathname();
    const { loading: authLoading } = useAuth();
    const { wishlist, removeFromWishlist } = useWishlist();
    const { addToCart } = useCart();
    const [refreshing, setRefreshing] = useState(false);

    const onRefresh = () => {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 1000);
    };

    const handleRemoveFromWishlist = (productGid: string) => {
        removeFromWishlist(productGid);
        Alert.alert('Success', 'Item removed from wishlist');
    };

    const handleAddToCart = async (item: WishlistItem) => {
        try {
            const productResponse = await fetchProductById(item.productGid);
            const productData =
                productResponse?.data?.product ?? productResponse?.product ?? null;

            if (!productData) {
                Alert.alert('Error', 'Unable to load product details.');
                return;
            }

            const variants = productData.variants?.edges
                ? productData.variants.edges.map((edge: any) => edge?.node).filter(Boolean)
                : Array.isArray(productData.variants)
                    ? productData.variants
                    : [];

            const decision = decideQuickAdd({ ...productData, variants });
            if (decision.action === 'sold_out') {
                Alert.alert('Sold out', 'This product is currently sold out.');
                return;
            }
            if (decision.action === 'choose') {
                router.push({ pathname: '/(tabs)/product-details', params: { id: productData.id ?? item.productGid } } as any);
                return;
            }
            const primaryVariant = variants.find((v: any) => v?.id === decision.variantId) ?? variants[0];
            const variantId = primaryVariant?.id;

            if (!variantId) {
                Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                return;
            }

            const price =
                (decision.priceAmount != null ? formatMoney(decision.priceAmount, decision.currencyCode) : null) ||
                item.price ||
                formatMoney(
                    primaryVariant?.price?.amount ?? primaryVariant?.price,
                    primaryVariant?.price?.currencyCode ?? 'USD'
                );

            const cartItem = {
                id: productData.id ?? item.productGid,
                title: item.title ?? '',
                price,
                imageUrl: item.imageUrl ?? '',
                quantity: 1,
                variantId,
            };

            addToCart(cartItem);
            Alert.alert('Success', 'Item added to cart');
        } catch (error) {
            logger.error('Failed to add wishlist item to cart', error);
            Alert.alert('Error', 'Unable to add item to cart right now.');
        }
    };

    const handleProductPress = (productGid: string) => {
        router.push({
            pathname: '/(tabs)/product-details',
            params: { id: productGid, from: 'wishlist', returnTo: pathname },
        });
    };

    if (authLoading) {
        return (
            <View style={wl.center}>
                <Text style={{ color: '#6B7280' }}>Loading...</Text>
            </View>
        );
    }

    return (
        <View style={wl.root}>
            <View style={wl.header}>
                <Text style={wl.headerTitle}>My Wishlist</Text>
                <Text style={wl.headerCount}>{wishlist.length} items</Text>
            </View>

            <ScrollView
                style={wl.scroll}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
            >
                {wishlist.length === 0 ? (
                    <EmptyWishlist onBrowse={() => router.push('/(tabs)/categories')} />
                ) : (
                    wishlist.map((item) => (
                        <View key={item.id} style={wl.card}>
                            <TouchableOpacity
                                onPress={() => handleRemoveFromWishlist(item.productGid)}
                                style={wl.removeBtn}
                                accessibilityLabel="Remove from wishlist"
                                accessibilityRole="button"
                            >
                                <FontAwesome name="times" size={14} color="#6B7280" />
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={() => handleProductPress(item.productGid)}
                                style={wl.row}
                                accessibilityLabel={`View ${item.title}`}
                                accessibilityRole="button"
                            >
                                <Image
                                    source={{ uri: item.imageUrl || 'https://via.placeholder.com/150' }}
                                    style={{
                                        width: THUMB,
                                        height: THUMB,
                                        borderRadius: 12,
                                        marginRight: 16,
                                    }}
                                    resizeMode="cover"
                                    accessibilityLabel={`${item.title} product image`}
                                />

                                <View style={wl.info}>
                                    <Text style={wl.title} numberOfLines={3}>
                                        {item.title}
                                    </Text>
                                    <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}>
                                        <ProductPriceDisplay size="md" price={item.price ?? '$0.00'} />
                                        <Text style={[wl.price, { marginLeft: 4, fontWeight: '500' }]}>each</Text>
                                    </View>
                                    {item.availableForSale === false && (
                                        <View style={wl.oosBadge}>
                                            <Text style={wl.oosText}>Out of Stock</Text>
                                        </View>
                                    )}
                                    <Text style={wl.date}>
                                        Added {new Date(item.addedAt).toLocaleDateString()}
                                    </Text>
                                </View>
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={() => handleAddToCart(item)}
                                disabled={!item.availableForSale}
                                style={[wl.cta, item.availableForSale ? wl.ctaOn : wl.ctaOff]}
                                accessibilityLabel={item.availableForSale ? 'Add to cart' : 'Out of stock'}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: !item.availableForSale }}
                            >
                                <Text style={wl.ctaText}>
                                    {item.availableForSale ? 'ADD TO CART' : 'OUT OF STOCK'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ))
                )}
            </ScrollView>
        </View>
    );
}
