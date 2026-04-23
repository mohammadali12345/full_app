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

    const getStatusColor = (status: string) => {
        switch (status.toLowerCase()) {
            case 'paid':
                return '#10B981';
            case 'pending':
                return '#F59E0B';
            case 'fulfilled':
                return '#3B82F6';
            case 'cancelled':
                return '#EF4444';
            default:
                return '#6B7280';
        }
    };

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
                    <View className="flex-1 justify-center items-center py-20">
                        <FontAwesome name="shopping-bag" size={64} color="#D1D5DB" />
                        <Text className="text-xl font-semibold text-gray-500 mt-4 mb-2">
                            No orders yet
                        </Text>
                        <Text className="text-gray-400 text-center mb-6">
                            Start shopping to see your orders here
                        </Text>
                        <TouchableOpacity
                            onPress={() => router.push('/(tabs)/categories')}
                            className="bg-blue-500 px-6 py-3 rounded-full"
                        >
                            <Text className="text-white font-semibold">Start Shopping</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View className="space-y-4">
                        {orders.map((order) => (
                            <TouchableOpacity
                                key={order.id}
                                onPress={() => router.push({
                                    pathname: '/(tabs)/order-details',
                                    params: { orderId: order.id }
                                })}
                                className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm"
                            >
                                {/* Order Header */}
                                <View className="flex-row justify-between items-start mb-3">
                                    <View>
                                        <Text className="text-lg font-semibold text-gray-900">
                                            {order.name}
                                        </Text>
                                        <Text className="text-gray-500 text-sm">
                                            {formatDate(order.createdAt)}
                                        </Text>
                                    </View>
                                    <View className="items-end">
                                        <Text className="text-lg font-bold text-gray-900">
                                            ${order.totalPrice.amount} {order.totalPrice.currencyCode}
                                        </Text>
                                        <View
                                            className="px-2 py-1 rounded-full mt-1"
                                            style={{ backgroundColor: getStatusColor(order.financialStatus) + '20' }}
                                        >
                                            <Text
                                                className="text-xs font-medium capitalize"
                                                style={{ color: getStatusColor(order.financialStatus) }}
                                            >
                                                {order.financialStatus}
                                            </Text>
                                        </View>
                                    </View>
                                </View>

                                {/* Order Items Preview */}
                                <View className="border-t border-gray-100 pt-3">
                                    <Text className="text-sm text-gray-600 mb-2">
                                        {order.lineItems.length} item{order.lineItems.length !== 1 ? 's' : ''}
                                    </Text>
                                    <View className="flex-row">
                                        {order.lineItems.slice(0, 3).map((item, index) => (
                                            <View key={item.id} className="mr-2">
                                                <View className="w-12 h-12 bg-gray-100 rounded-lg">
                                                    {item.variant.image ? (
                                                        <Image
                                                            source={{ uri: item.variant.image }}
                                                            style={{ width: 48, height: 48, borderRadius: 8 }}
                                                            resizeMode="cover"
                                                        />
                                                    ) : (
                                                        <View className="w-full h-full justify-center items-center">
                                                            <FontAwesome name="image" size={16} color="#9CA3AF" />
                                                        </View>
                                                    )}
                                                </View>
                                            </View>
                                        ))}
                                        {order.lineItems.length > 3 && (
                                            <View className="w-12 h-12 bg-gray-100 rounded-lg justify-center items-center">
                                                <Text className="text-xs font-medium text-gray-600">
                                                    +{order.lineItems.length - 3}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                </View>

                                {/* View Details */}
                                <View className="flex-row justify-end mt-3 pt-3 border-t border-gray-100">
                                    <TouchableOpacity className="flex-row items-center">
                                        <Text className="text-blue-600 font-medium mr-1">View Details</Text>
                                        <FontAwesome name="chevron-right" size={12} color="#2563EB" />
                                    </TouchableOpacity>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}
