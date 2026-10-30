import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    ScrollView,
    Image,
    Alert,
    RefreshControl,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { getOrder, Order } from '@/api/orders';
import BackButton from '@/components/BackButtons';
import { logger } from '@/utils/logger';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import { formatOrderLineItemPrice, formatShopifyMoney } from '@/utils/money';

export default function OrderDetailsScreen() {
    const router = useRouter();
    const { orderId } = useLocalSearchParams<{ orderId: string }>();
    const { user, loading: authLoading } = useAuth();
    const [order, setOrder] = useState<Order | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        if (!authLoading && !user) {
            router.replace('/login');
        }
    }, [authLoading, user]);

    const fetchOrder = async () => {
        if (!orderId) return;

        try {
            const orderData = await getOrder(orderId);
            setOrder(orderData);
        } catch (error) {
            logger.error('Failed to fetch order:', error);
            Alert.alert('Error', 'Failed to load order details');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        if (user && orderId) {
            fetchOrder();
        }
    }, [user, orderId]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchOrder();
    };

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
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    if (authLoading || loading) {
        return (
            <View className="flex-1 justify-center items-center bg-white">
                <Text className="text-gray-500">Loading order details...</Text>
            </View>
        );
    }

    if (!user || !order) {
        return null;
    }

    return (
        <View className="flex-1" style={{ backgroundColor: APP_SCREEN_BACKGROUND }}>
            <ScrollView
                className="flex-1 px-4 pt-6"
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
            >
                <BackButton title="Order Details" fallbackRoute="/(tabs)/orders" />

                {/* Order Header */}
                <View className="bg-white border border-gray-200 rounded-lg p-4 mb-4 shadow-sm">
                    <View className="flex-row justify-between items-start mb-3">
                        <View>
                            <Text className="text-xl font-bold text-gray-900">
                                {order.name}
                            </Text>
                            <Text className="text-gray-500 text-sm">
                                Placed on {formatDate(order.createdAt)}
                            </Text>
                        </View>
                        <View
                            className="px-3 py-1 rounded-full"
                            style={{ backgroundColor: getStatusColor(order.financialStatus) + '20' }}
                        >
                            <Text
                                className="text-sm font-medium capitalize"
                                style={{ color: getStatusColor(order.financialStatus) }}
                            >
                                {order.financialStatus}
                            </Text>
                        </View>
                    </View>

                    <View className="border-t border-gray-100 pt-3">
                        <View className="flex-row justify-between items-center">
                            <Text className="text-lg font-semibold text-gray-900">Total</Text>
                            <Text className="text-xl font-bold text-gray-900">
                                {formatShopifyMoney(order.totalPrice)}
                            </Text>
                        </View>
                        {order.subtotalPrice?.amount != null &&
                        String(order.subtotalPrice.amount).trim() !== '' ? (
                            <View className="flex-row justify-between items-center mt-1">
                                <Text className="text-gray-600">Subtotal</Text>
                                <Text className="text-gray-600">
                                    {formatShopifyMoney(order.subtotalPrice)}
                                </Text>
                            </View>
                        ) : null}
                        {order.totalTax?.amount != null &&
                        String(order.totalTax.amount).trim() !== '' ? (
                            <View className="flex-row justify-between items-center mt-1">
                                <Text className="text-gray-600">Tax</Text>
                                <Text className="text-gray-600">
                                    {formatShopifyMoney(order.totalTax)}
                                </Text>
                            </View>
                        ) : null}
                    </View>
                </View>

                {/* Order Items */}
                <View className="bg-white border border-gray-200 rounded-lg p-4 mb-4 shadow-sm">
                    <Text className="text-lg font-semibold text-gray-900 mb-3">
                        Order Items ({order.lineItems.length})
                    </Text>

                    {order.lineItems.map((item) => (
                        <View key={item.id} className="flex-row items-center py-3 border-b border-gray-100 last:border-b-0">
                            <View className="w-16 h-16 bg-gray-100 rounded-lg mr-3">
                                {item.imageUrl || item.variant.image ? (
                                    <Image
                                        source={{ uri: item.imageUrl || item.variant.image }}
                                        style={{ width: 64, height: 64, borderRadius: 8 }}
                                        resizeMode="cover"
                                    />
                                ) : (
                                    <View className="w-full h-full justify-center items-center">
                                        <FontAwesome name="image" size={20} color="#9CA3AF" />
                                    </View>
                                )}
                            </View>

                            <View className="flex-1">
                                <Text className="text-base font-medium text-gray-900" numberOfLines={2}>
                                    {item.productTitle || item.title}
                                </Text>
                                <Text className="text-sm text-gray-500 mt-1">
                                    {item.variantTitle || item.variant.title}
                                </Text>
                                <View className="flex-row justify-between items-center mt-2">
                                    <Text className="text-sm text-gray-600">
                                        Qty: {item.quantity}
                                    </Text>
                                    <Text className="text-base font-semibold text-gray-900">
                                        {formatOrderLineItemPrice(item)}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    ))}
                </View>

                {/* Shipping Address */}
                {order.shippingAddress && (
                    <View className="bg-white border border-gray-200 rounded-lg p-4 mb-4 shadow-sm">
                        <Text className="text-lg font-semibold text-gray-900 mb-3">
                            Shipping Address
                        </Text>
                        <Text className="text-gray-700">
                            {order.shippingAddress.firstName} {order.shippingAddress.lastName}
                        </Text>
                        <Text className="text-gray-700">{order.shippingAddress.address1}</Text>
                        {order.shippingAddress.address2 && (
                            <Text className="text-gray-700">{order.shippingAddress.address2}</Text>
                        )}
                        <Text className="text-gray-700">
                            {order.shippingAddress.city}, {order.shippingAddress.province} {order.shippingAddress.zip}
                        </Text>
                        <Text className="text-gray-700">{order.shippingAddress.country}</Text>
                    </View>
                )}

                {/* Order Status */}
                <View className="bg-white border border-gray-200 rounded-lg p-4 mb-4 shadow-sm">
                    <Text className="text-lg font-semibold text-gray-900 mb-3">
                        Order Status
                    </Text>
                    <View className="space-y-2">
                        <View className="flex-row items-center">
                            <FontAwesome
                                name="check-circle"
                                size={16}
                                color={order.financialStatus === 'paid' ? '#10B981' : '#D1D5DB'}
                            />
                            <Text className="ml-2 text-gray-700">Payment {order.financialStatus === 'paid' ? 'Completed' : 'Pending'}</Text>
                        </View>
                        <View className="flex-row items-center">
                            <FontAwesome
                                name="check-circle"
                                size={16}
                                color={order.fulfillmentStatus === 'fulfilled' ? '#10B981' : '#D1D5DB'}
                            />
                            <Text className="ml-2 text-gray-700">Fulfillment {order.fulfillmentStatus === 'fulfilled' ? 'Completed' : 'Pending'}</Text>
                        </View>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}
