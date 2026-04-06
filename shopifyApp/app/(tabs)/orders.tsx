import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Image,
    RefreshControl,
    Alert,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { getMyOrders, Order } from '@/api/orders';
import { logger } from '@/utils/logger';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

export default function OrdersScreen() {
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        if (!authLoading && !user) {
            router.replace('/login');
        }
    }, [authLoading, user]);

    const fetchOrders = async () => {
        try {
            const response = await getMyOrders({ first: 50 });
            setOrders(response.orders);
        } catch (error) {
            logger.error('Failed to fetch orders:', error);
            Alert.alert('Error', 'Failed to load orders');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        if (user) {
            fetchOrders();
        }
    }, [user]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchOrders();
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
            month: 'short',
            day: 'numeric',
        });
    };

    if (authLoading || loading) {
        return (
            <View className="flex-1 justify-center items-center bg-white">
                <Text className="text-gray-500">Loading orders...</Text>
            </View>
        );
    }

    if (!user) {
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
                {/* Header */}
                <View className="flex-row items-center justify-between mb-6">
                    <Text className="text-2xl font-bold text-gray-900">My Orders</Text>
                    <Text className="text-gray-500">{orders.length} orders</Text>
                </View>

                {orders.length === 0 ? (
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
                                                            className="w-full h-full rounded-lg"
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
