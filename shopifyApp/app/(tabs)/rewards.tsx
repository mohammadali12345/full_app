import React, { useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useLoyalty } from '@/hooks/useLoyalty';
import { formatPoints } from '@/utils/format';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

export default function RewardsScreen() {
    const router = useRouter();
    const { balance, loading } = useLoyalty();
    const [refreshing, setRefreshing] = useState(false);

    const onRefresh = async () => {
        setRefreshing(true);
        // Add refresh logic here if needed
        setTimeout(() => setRefreshing(false), 1000);
    };

    if (loading) {
        return (
            <View className="flex-1 justify-center items-center bg-white">
                <ActivityIndicator size="large" color="#8B5CF6" />
                <Text className="text-gray-500 mt-4">Loading your rewards...</Text>
            </View>
        );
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
                <View className="items-center mb-8">
                    <View className="w-20 h-20 bg-gradient-to-r from-purple-400 to-pink-300 rounded-full items-center justify-center mb-4">
                        <FontAwesome name="star" size={32} color="white" />
                    </View>
                    <Text className="text-2xl font-bold text-gray-900">FaceShine Rewards</Text>
                    <Text className="text-gray-500 text-center">
                        Earn points with every purchase and unlock exclusive rewards
                    </Text>
                </View>

                {/* Glow Points Card */}
                <View className="bg-gradient-to-r from-purple-400 to-pink-300 rounded-2xl p-6 mb-6">
                    <View className="flex-row items-center justify-between">
                        <View>
                            <Text className="text-white text-sm opacity-90">Your Glow Points</Text>
                            <Text className="text-white text-4xl font-bold">
                                {formatPoints(balance?.balance ?? 0)}
                            </Text>
                            <Text className="text-white text-sm opacity-90 mt-1">Available Balance</Text>
                        </View>
                        <View className="items-center">
                            <View className="w-12 h-12 bg-black rounded-full items-center justify-center mb-2">
                                <FontAwesome name="star" size={20} color="white" />
                            </View>
                            <View className="w-16 h-16 bg-white bg-opacity-20 rounded-full items-center justify-center">
                                <FontAwesome name="gift" size={24} color="white" />
                            </View>
                        </View>
                    </View>
                    <TouchableOpacity
                        onPress={() => router.push('/rewards-history')}
                        className="mt-4 bg-black rounded-lg py-4 px-4"
                    >
                        <Text className="text-white font-semibold text-center text-lg">VIEW HISTORY</Text>
                    </TouchableOpacity>
                </View>

                {/* Summary Cards */}
                <View className="flex-row gap-4 mb-6">
                    <View className="flex-1 bg-white rounded-2xl p-4 items-center shadow-sm border border-gray-100">
                        <FontAwesome name="shopping-bag" size={24} color="#8B5CF6" />
                        <Text className="text-2xl font-bold text-black mt-2">0</Text>
                        <Text className="text-gray-600 text-sm">Orders</Text>
                    </View>
                    <View className="flex-1 bg-white rounded-2xl p-4 items-center shadow-sm border border-gray-100">
                        <FontAwesome name="trophy" size={24} color="#F59E0B" />
                        <Text className="text-2xl font-bold text-black mt-2">0</Text>
                        <Text className="text-gray-600 text-sm">Rewards</Text>
                    </View>
                </View>

                {/* Loyalty Tiers */}
                <View className="mb-6">
                    <Text className="text-lg font-semibold text-gray-900 mb-4">Your Glow Journey</Text>
                    <View className="flex-row justify-between">
                        {[
                            { name: 'Glow Ready', icon: 'check', color: '#10B981', points: '0-100' },
                            { name: 'Glow Up', icon: 'arrow-up', color: '#3B82F6', points: '101-500' },
                            { name: 'Glow Pro', icon: 'star', color: '#F59E0B', points: '501-1000' },
                            { name: 'Glow Expert', icon: 'star', color: '#8B5CF6', points: '1000+' }
                        ].map((tier, index) => (
                            <View key={index} className="items-center flex-1">
                                <View className="w-12 h-12 bg-purple-100 rounded-full items-center justify-center mb-2">
                                    <FontAwesome name={tier.icon as 'check' | 'arrow-up' | 'star'} size={16} color={tier.color} />
                                </View>
                                <Text className="text-xs text-gray-600 text-center font-medium">{tier.name}</Text>
                                <Text className="text-xs text-gray-400 text-center">{tier.points}</Text>
                            </View>
                        ))}
                    </View>
                </View>

                {/* Menu Items */}
                <View className="space-y-4 mb-8">
                    <TouchableOpacity
                        onPress={() => router.push('/rewards-history')}
                        className="bg-white border border-gray-200 rounded-lg p-5 flex-row items-center shadow-sm"
                    >
                        <FontAwesome name="history" size={20} color="#6B7280" />
                        <Text className="ml-3 text-gray-900 font-medium flex-1">Rewards History</Text>
                        <FontAwesome name="chevron-right" size={16} color="#9CA3AF" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() =>
                            Alert.alert('Orders Coming Soon', 'Order history will be available soon.')
                        }
                        className="bg-white border border-gray-200 rounded-lg p-5 flex-row items-center shadow-sm"
                    >
                        <FontAwesome name="shopping-bag" size={20} color="#6B7280" />
                        <Text className="ml-3 text-gray-900 font-medium flex-1">My Orders</Text>
                        <FontAwesome name="chevron-right" size={16} color="#9CA3AF" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => router.push('/(tabs)/wishlist')}
                        className="bg-white border border-gray-200 rounded-lg p-5 flex-row items-center shadow-sm"
                    >
                        <FontAwesome name="heart" size={20} color="#6B7280" />
                        <Text className="ml-3 text-gray-900 font-medium flex-1">Wishlist</Text>
                        <FontAwesome name="chevron-right" size={16} color="#9CA3AF" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => router.push('/(tabs)/two')}
                        className="bg-white border border-gray-200 rounded-lg p-5 flex-row items-center shadow-sm"
                    >
                        <FontAwesome name="user" size={20} color="#6B7280" />
                        <Text className="ml-3 text-gray-900 font-medium flex-1">Profile</Text>
                        <FontAwesome name="chevron-right" size={16} color="#9CA3AF" />
                    </TouchableOpacity>
                </View>

                {/* How to Earn Points */}
                <View className="mb-8">
                    <Text className="text-lg font-semibold text-gray-900 mb-4">How to Earn Glow Points</Text>
                    <View className="space-y-3">
                        <View className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center">
                            <FontAwesome name="shopping-cart" size={20} color="#10B981" />
                            <Text className="ml-3 text-gray-900 font-medium">Make a purchase</Text>
                            <Text className="ml-auto text-purple-600 font-semibold">+10 pts</Text>
                        </View>

                        <View className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center">
                            <FontAwesome name="star" size={20} color="#F59E0B" />
                            <Text className="ml-3 text-gray-900 font-medium">Leave a review</Text>
                            <Text className="ml-auto text-purple-600 font-semibold">+5 pts</Text>
                        </View>

                        <View className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center">
                            <FontAwesome name="share" size={20} color="#3B82F6" />
                            <Text className="ml-3 text-gray-900 font-medium">Share on social</Text>
                            <Text className="ml-auto text-purple-600 font-semibold">+3 pts</Text>
                        </View>

                        <View className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center">
                            <FontAwesome name="birthday-cake" size={20} color="#8B5CF6" />
                            <Text className="ml-3 text-gray-900 font-medium">Birthday bonus</Text>
                            <Text className="ml-auto text-purple-600 font-semibold">+50 pts</Text>
                        </View>
                    </View>
                </View>

                {/* Bottom Spacing for Better Clickability */}
                <View className="h-20" />
            </ScrollView>
        </View>
    );
}   
