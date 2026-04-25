import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Image,
    RefreshControl,
    Alert,
    StyleSheet,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/hooks/useAuth';
import type { AuthUser } from '@/types/auth';
import { getMyOrders, Order } from '@/api/orders';
import { logger } from '@/utils/logger';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import { HeaderBackButton } from '@/components/HeaderBackButton';

const TEXT = '#111827';
const MUTED = '#6B7280';
const BORDER = 'rgba(17, 24, 39, 0.1)';

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: APP_SCREEN_BACKGROUND },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingBottom: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: BORDER,
        backgroundColor: APP_SCREEN_BACKGROUND,
    },
    headerTitle: {
        flex: 1,
        fontSize: 20,
        fontWeight: '800',
        color: TEXT,
        letterSpacing: -0.3,
        marginHorizontal: 8,
    },
    headerMeta: { fontSize: 14, fontWeight: '600', color: MUTED },
    orderCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: BORDER,
        padding: 14,
        marginBottom: 12,
    },
    orderTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    orderDate: { fontSize: 13, color: MUTED, fontWeight: '500' },
    orderTotal: { fontSize: 16, color: TEXT, fontWeight: '800' },
    itemCountBadge: {
        backgroundColor: '#F3F4F6',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    itemCountText: { fontSize: 12, color: '#374151', fontWeight: '600' },
    lineItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: '#F3F4F6',
    },
    lineItemImageWrap: {
        width: 56,
        height: 56,
        borderRadius: 12,
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center',
    },
    lineItemImage: { width: '100%', height: '100%' },
    lineItemBody: { flex: 1, marginLeft: 12, marginRight: 8 },
    lineItemTitle: { fontSize: 14, fontWeight: '700', color: TEXT },
    lineItemVariant: { fontSize: 12, color: MUTED, marginTop: 2 },
    lineItemMeta: { fontSize: 12, color: '#4B5563', marginTop: 4 },
    lineItemPrice: { fontSize: 14, fontWeight: '700', color: TEXT },
    emptyStateWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 56 },
    emptyTitle: { fontSize: 20, fontWeight: '700', color: TEXT, marginTop: 14, marginBottom: 8, textAlign: 'center' },
    emptySub: { fontSize: 14, color: MUTED, textAlign: 'center', marginBottom: 20 },
    shopBtn: { backgroundColor: '#111827', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999 },
    shopBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});

const TAB_BACK_ROUTES = ['two', 'index', 'categories', 'wishlist', 'cart', 'rewards'] as const;
type TabBackName = (typeof TAB_BACK_ROUTES)[number];

function isTabBackName(s: string): s is TabBackName {
    return (TAB_BACK_ROUTES as readonly string[]).includes(s);
}

/** True when the app user is tied to a Shopify customer GID (orders webhooks / my-orders can match). */
function hasShopifyCustomerLink(user: AuthUser | null | undefined): boolean {
    if (!user) return false;
    const sc = typeof user.shopifyCustomer === 'string' ? user.shopifyCustomer.trim() : '';
    if (sc.length > 0) return true;
    const sid = typeof user.shopifyCustomerId === 'string' ? user.shopifyCustomerId.trim() : '';
    return sid.length > 0;
}

export default function OrdersScreen() {
    const router = useRouter();
    const fromParam = useLocalSearchParams<{ from?: string | string[] }>().from;
    const from = Array.isArray(fromParam) ? fromParam[0] : fromParam;
    const insets = useSafeAreaInsets();
    const { user, loading: authLoading, refreshUser } = useAuth();
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [isStoreLinked, setIsStoreLinked] = useState(false);
    const ordersRequestInFlightRef = useRef(false);
    const lastLoadedKeyRef = useRef<string | null>(null);

    useEffect(() => {
        if (!authLoading && !user) {
            router.replace('/login');
        }
    }, [authLoading, user]);

    const fetchOrders = async (reason: string) => {
        if (ordersRequestInFlightRef.current) return;
        ordersRequestInFlightRef.current = true;
        try {
            const response = await getMyOrders({ first: 50 });
            logger.debug('[orders] API response', {
                reason,
                userId: user?.id,
                linkedLocal: hasShopifyCustomerLink(user),
                responseOrdersLength: response.orders?.length ?? 0,
            });
            setOrders(response.orders);
        } catch (error) {
            logger.error('Failed to fetch orders:', error);
            Alert.alert('Error', 'Failed to load orders');
        } finally {
            setLoading(false);
            setRefreshing(false);
            ordersRequestInFlightRef.current = false;
        }
    };

    useEffect(() => {
        if (authLoading || !user?.id) return;
        let cancelled = false;
        const run = async () => {
            const refreshed = await refreshUser().catch(() => null);
            if (cancelled) return;
            const effectiveUser = refreshed ?? user;
            const linked = hasShopifyCustomerLink(effectiveUser);
            setIsStoreLinked(linked);
            logger.debug('[orders] link check', {
                userId: effectiveUser?.id,
                linked,
                source: refreshed ? 'refreshUser' : 'cachedUser',
            });
        const loadKey = `${user.id}:${linked ? '1' : '0'}`;
        if (lastLoadedKeyRef.current === loadKey) return;
        lastLoadedKeyRef.current = loadKey;

        if (!linked) {
            setOrders([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }

        setLoading(true);
            fetchOrders('initial_or_linked');
        };
        run();
        return () => {
            cancelled = true;
        };
    }, [authLoading, user, refreshUser]);

    const onRefresh = () => {
        if (!user || !isStoreLinked) return;
        setRefreshing(true);
        fetchOrders('pull_to_refresh');
    };

    useEffect(() => {
        logger.debug('[orders] mapped orders length before render', {
            userId: user?.id,
            isStoreLinked,
            ordersLength: orders.length,
        });
    }, [user?.id, isStoreLinked, orders.length]);

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    };

    const headerPadTop = Math.max(insets.top + 8, 48);

    const goBack = () => {
        // Tab sibling screens: router.back() often returns to the initial tab (Home), not the screen you came from.
        if (from === 'profile') {
            if (router.canGoBack()) router.back();
            else router.push('/profile' as Href);
            return;
        }
        if (from && isTabBackName(from)) {
            router.push(`/(tabs)/${from}` as Href);
            return;
        }
        router.push('/(tabs)/two' as Href);
    };

    if (authLoading || loading) {
        return (
            <View style={styles.screen}>
                <View style={[styles.header, { paddingTop: headerPadTop }]}>
                    <HeaderBackButton onPress={goBack} iconColor={TEXT} style={{ marginLeft: -8 }} />
                    <Text style={styles.headerTitle} numberOfLines={1}>
                        My orders
                    </Text>
                    <View style={{ minWidth: 64 }} />
                </View>
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={{ fontSize: 15, color: MUTED }}>Loading orders…</Text>
                </View>
            </View>
        );
    }

    if (!user) {
        return null;
    }

    console.log("ORDERS STATE:", orders);

    return (
        <View style={styles.screen}>
            <View style={[styles.header, { paddingTop: headerPadTop }]}>
                <HeaderBackButton onPress={goBack} iconColor={TEXT} style={{ marginLeft: -8 }} />
                <Text style={styles.headerTitle} numberOfLines={1}>
                    My orders
                </Text>
                <Text style={styles.headerMeta}>
                    {isStoreLinked ? `${orders.length} orders` : ''}
                </Text>
            </View>
            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 }}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TEXT} />
                }
                showsVerticalScrollIndicator={false}
            >

                {!isStoreLinked ? (
                    <View
                        style={{
                            paddingVertical: 32,
                            paddingHorizontal: 8,
                            alignItems: 'center',
                        }}
                    >
                        <FontAwesome name="link" size={56} color="#D1D5DB" />
                        <Text
                            style={{
                                fontSize: 18,
                                fontWeight: '700',
                                color: TEXT,
                                textAlign: 'center',
                                marginTop: 20,
                                marginBottom: 12,
                            }}
                        >
                            Your account is not linked to store orders yet
                        </Text>
                        <Text
                            style={{
                                fontSize: 15,
                                color: MUTED,
                                textAlign: 'center',
                                lineHeight: 22,
                                maxWidth: 320,
                            }}
                        >
                            Sign in with the same email you use at checkout, or contact support to link your
                            store account.
                        </Text>
                    </View>
                ) : orders.length === 0 ? (
                    <View style={styles.emptyStateWrap}>
                        <FontAwesome name="shopping-bag" size={64} color="#D1D5DB" />
                        <Text style={styles.emptyTitle}>
                            You don't have any orders yet.
                        </Text>
                        <Text style={styles.emptySub}>
                            Your FaceShine purchases will appear here once you place an order.
                        </Text>
                        <TouchableOpacity
                            onPress={() => router.push('/(tabs)/categories')}
                            style={styles.shopBtn}
                        >
                            <Text style={styles.shopBtnText}>Start Shopping</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View>
                        {orders.map((order, orderIndex) => {
                            console.log("ORDER:", order);
                            return (
                            <View key={`${order.createdAt}-${orderIndex}`} style={styles.orderCard}>
                                <View style={styles.orderTopRow}>
                                    <Text style={styles.orderDate}>{formatDate(order.createdAt)}</Text>
                                    <View style={styles.itemCountBadge}>
                                        <Text style={styles.itemCountText}>
                                            {order.itemCount} item{order.itemCount !== 1 ? 's' : ''}
                                        </Text>
                                    </View>
                                </View>

                                {order.lineItems.map((item, itemIndex) => (
                                    <View
                                        key={`${item.productTitle}-${item.variantTitle ?? ''}-${itemIndex}`}
                                        style={styles.lineItemRow}
                                    >
                                        {(() => {
                                            const legacyItem = item as unknown as {
                                                title?: string;
                                                variant?: {
                                                    title?: string;
                                                    image?: string;
                                                    price?: { amount?: string | number; currencyCode?: string };
                                                };
                                            };
                                            try {
                                                console.log("LINE ITEM:", item);
                                                console.log("LINE ITEM price fields:", {
                                                    itemPrice: item.price,
                                                    variantPrice: legacyItem.variant?.price,
                                                    imageUrl: item.imageUrl,
                                                    variantImage: legacyItem.variant?.image,
                                                    productTitle: item.productTitle,
                                                    title: legacyItem.title,
                                                });
                                                if (!item.price && !legacyItem.variant?.price) {
                                                    console.error("MISSING PRICE:", item);
                                                }

                                                const safePrice = item.price ?? legacyItem.variant?.price;
                                                const safeImage = item.imageUrl ?? legacyItem.variant?.image;
                                                const safeTitle = item.productTitle ?? legacyItem.title ?? 'Product';
                                                const safeVariantTitle = item.variantTitle ?? legacyItem.variant?.title ?? '';
                                                return (
                                                <>
                                        <View style={styles.lineItemImageWrap}>
                                            {safeImage ? (
                                                <Image source={{ uri: safeImage }} style={styles.lineItemImage} resizeMode="cover" />
                                            ) : (
                                                <FontAwesome name="image" size={16} color="#9CA3AF" />
                                            )}
                                        </View>
                                        <View style={styles.lineItemBody}>
                                            <Text style={styles.lineItemTitle} numberOfLines={2}>
                                                {safeTitle}
                                            </Text>
                                            {safeVariantTitle && safeVariantTitle.toLowerCase() !== 'default title' ? (
                                                <Text style={styles.lineItemVariant} numberOfLines={1}>
                                                    {safeVariantTitle}
                                                </Text>
                                            ) : null}
                                            <Text style={styles.lineItemMeta}>Qty {item.quantity}</Text>
                                        </View>
                                        <Text style={styles.lineItemPrice}>
                                            {(safePrice?.currencyCode ?? order.totalPrice.currencyCode ?? 'USD')} {Number(safePrice?.amount ?? 0).toFixed(2)}
                                        </Text>
                                                </>
                                                );
                                            } catch (error) {
                                                console.error("RENDER ERROR:", error);
                                                return null;
                                            }
                                        })()}
                                    </View>
                                ))}

                                <View style={[styles.orderTopRow, { marginBottom: 0, marginTop: 8 }]}>
                                    <Text style={styles.orderDate}>Total</Text>
                                    <Text style={styles.orderTotal}>
                                        {order.totalPrice.currencyCode} {Number(order.totalPrice.amount || 0).toFixed(2)}
                                    </Text>
                                </View>
                            </View>
                        )})}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}
