import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, RefreshControl, Alert, StyleSheet } from 'react-native';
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
            setLoading(true);
            fetchOrders('initial_or_linked');
        };
        run();
        return () => {
            cancelled = true;
        };
    }, [authLoading, user, refreshUser]);

    const onRefresh = () => {
        if (!user) return;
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
        // Prefer native back stack to avoid remounting tab routes (e.g. Home banners).
        if (router.canGoBack()) {
            router.back();
            return;
        }

        if (from === 'profile') {
            router.push('/profile' as Href);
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
                    {`${orders.length} orders`}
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

                {orders.length === 0 ? (
                    <View className="flex-1 justify-center items-center py-20">
                        <FontAwesome name="shopping-bag" size={64} color="#D1D5DB" />
                        <Text className="text-xl font-semibold text-gray-500 mt-4 mb-2">
                            No orders yet
                        </Text>
                    </View>
                ) : (
                    <View className="space-y-4">
                        {orders.map((order, orderIndex) => (
                            <View
                                key={`${order.createdAt}-${orderIndex}`}
                                className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm"
                            >
                                <View className="flex-row justify-between items-start mb-3">
                                    <View>
                                        <Text className="text-lg font-semibold text-gray-900">
                                            {formatDate(order.createdAt)}
                                        </Text>
                                        <Text className="text-gray-500 text-sm">
                                            {order.itemCount} item{order.itemCount !== 1 ? 's' : ''}
                                        </Text>
                                    </View>
                                    <View className="items-end">
                                        <Text className="text-lg font-bold text-gray-900">
                                            ${order.totalPrice.amount} {order.totalPrice.currencyCode}
                                        </Text>
                                    </View>
                                </View>

                                <View className="border-t border-gray-100 pt-3">
                                    {order.lineItems.map((item, itemIndex) => (
                                        <View key={`${order.createdAt}-${itemIndex}`} className="flex-row items-center mb-2">
                                            <View className="w-12 h-12 bg-gray-100 rounded-lg mr-3 overflow-hidden">
                                                {item.imageUrl || item.variant.image ? (
                                                    <Image
                                                        source={{ uri: item.imageUrl || item.variant.image }}
                                                        style={{ width: 48, height: 48 }}
                                                        resizeMode="cover"
                                                    />
                                                ) : (
                                                    <View className="w-full h-full justify-center items-center">
                                                        <FontAwesome name="image" size={16} color="#9CA3AF" />
                                                    </View>
                                                )}
                                            </View>
                                            <View className="flex-1">
                                                <Text className="text-sm font-medium text-gray-900" numberOfLines={1}>
                                                    {item.productTitle || item.title}
                                                </Text>
                                                <Text className="text-xs text-gray-500" numberOfLines={1}>
                                                    {item.variantTitle || item.variant.title}
                                                </Text>
                                            </View>
                                            <Text className="text-sm text-gray-700 mr-2">x{item.quantity}</Text>
                                            <Text className="text-sm font-semibold text-gray-900">
                                                ${(item.price.amount || item.variant.price.amount)} {(item.price.currencyCode || item.variant.price.currencyCode)}
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            </View>
                        ))}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}
