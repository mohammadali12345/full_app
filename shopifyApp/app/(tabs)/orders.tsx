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
    const [apiExplicitNotLinked, setApiExplicitNotLinked] = useState(false);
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
            const nextOrders = Array.isArray(response?.orders) ? response.orders : [];
            setOrders(nextOrders);

            const responseAny = response as unknown as {
                linkedShopifyCustomer?: boolean;
                isLinked?: boolean;
                linked?: boolean;
            };
            const explicitlyNotLinked =
                responseAny?.linkedShopifyCustomer === false ||
                responseAny?.isLinked === false ||
                responseAny?.linked === false;

            if (nextOrders.length > 0) {
                setIsStoreLinked(true);
                setApiExplicitNotLinked(false);
            } else if (explicitlyNotLinked) {
                setIsStoreLinked(false);
                setApiExplicitNotLinked(true);
            } else {
                // No explicit "not linked" signal from API: show normal empty state.
                setIsStoreLinked(true);
                setApiExplicitNotLinked(false);
            }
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
        const loadKey = `${user.id}:${linked ? '1' : '0'}`;
        if (lastLoadedKeyRef.current === loadKey) return;
        lastLoadedKeyRef.current = loadKey;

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

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    };

    const formatDateTime = (dateString: string) => {
        const d = new Date(dateString);
        if (Number.isNaN(d.getTime())) return 'Date unavailable';
        return d.toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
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
                {apiExplicitNotLinked && orders.length === 0 ? (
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
                    <View className="space-y-4">
                        {orders.map((order, orderIndex) => {
                            const safeCreatedAt =
                                typeof order?.createdAt === 'string' ? order.createdAt : '';
                            const safeLineItems = Array.isArray(order?.lineItems) ? order.lineItems : [];
                            const safeTotalPrice =
                                order?.totalPrice && typeof order.totalPrice === 'object'
                                    ? order.totalPrice
                                    : { amount: '0', currencyCode: 'USD' };

                            return (
                                <View
                                    key={`${safeCreatedAt || 'order'}-${orderIndex}`}
                                    className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm"
                                >
                                    <View className="flex-row justify-between items-start mb-3">
                                        <Text className="text-gray-500 text-sm">
                                            {safeCreatedAt ? formatDateTime(safeCreatedAt) : 'Date unavailable'}
                                        </Text>
                                        <Text className="text-lg font-bold text-gray-900">
                                            {safeTotalPrice.currencyCode} {Number(safeTotalPrice.amount || 0).toFixed(2)}
                                        </Text>
                                    </View>

                                    {safeLineItems.length === 0 ? (
                                        <Text className="text-sm text-gray-500 border-t border-gray-100 pt-3">
                                            No items available for this order.
                                        </Text>
                                    ) : (
                                        <View className="border-t border-gray-100 pt-3">
                                            {safeLineItems.map((item, itemIndex) => {
                                                const anyItem = item as unknown as {
                                                    imageUrl?: string;
                                                    productTitle?: string;
                                                    title?: string;
                                                    quantity?: number;
                                                    price?: { amount?: string | number; currencyCode?: string };
                                                    variant?: {
                                                        image?: string;
                                                        price?: { amount?: string | number; currencyCode?: string };
                                                    };
                                                };
                                                const imageUrl = anyItem.imageUrl ?? anyItem.variant?.image;
                                                const title = anyItem.productTitle ?? anyItem.title ?? 'Product';
                                                const quantity =
                                                    typeof anyItem.quantity === 'number' && Number.isFinite(anyItem.quantity)
                                                        ? anyItem.quantity
                                                        : 1;
                                                const itemPrice = anyItem.price ?? anyItem.variant?.price;
                                                const itemCurrency = itemPrice?.currencyCode ?? safeTotalPrice.currencyCode ?? 'USD';
                                                const itemAmount = Number(itemPrice?.amount ?? 0).toFixed(2);

                                                return (
                                                    <View
                                                        key={`${title}-${itemIndex}`}
                                                        className="flex-row items-center py-2"
                                                    >
                                                        <View className="w-12 h-12 bg-gray-100 rounded-lg overflow-hidden justify-center items-center mr-3">
                                                            {imageUrl ? (
                                                                <Image
                                                                    source={{ uri: imageUrl }}
                                                                    style={{ width: 48, height: 48 }}
                                                                    resizeMode="cover"
                                                                />
                                                            ) : (
                                                                <FontAwesome name="image" size={16} color="#9CA3AF" />
                                                            )}
                                                        </View>
                                                        <View className="flex-1 mr-2">
                                                            <Text className="text-sm font-semibold text-gray-900" numberOfLines={2}>
                                                                {title}
                                                            </Text>
                                                            <Text className="text-xs text-gray-500 mt-1">
                                                                Qty {quantity}
                                                            </Text>
                                                        </View>
                                                        <Text className="text-sm font-semibold text-gray-900">
                                                            {itemCurrency} {itemAmount}
                                                        </Text>
                                                    </View>
                                                );
                                            })}
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}
