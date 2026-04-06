import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useLoyaltyContext } from '@/context/LoyaltyContext';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, loading: authLoading } = useAuth();
  const { balance, ledger, refresh, loading: loyaltyLoading } = useLoyaltyContext();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    if (user) {
      setRefreshing(true);
      await refresh();
      setRefreshing(false);
    }
  };

  if (authLoading) {
    return (
      <View className="flex-1 justify-center items-center" style={{ backgroundColor: APP_SCREEN_BACKGROUND }}>
        <Text className="text-gray-500">Loading...</Text>
      </View>
    );
  }

  // Unauthenticated layout — simple login/signup options only
  if (!user) {
    return (
      <View className="flex-1 bg-white">
        <ScrollView className="flex-1 px-4 pt-12" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          {/* Welcome Message */}
          <View className="items-center mb-12">
            <View className="w-20 h-20 rounded-full bg-purple-100 items-center justify-center mb-4">
              <FontAwesome name="user-circle" size={40} color="#7C3AED" />
            </View>
            <Text className="text-2xl font-bold text-gray-900 mb-2">Welcome to FaceShine</Text>
            <Text className="text-base text-gray-600 text-center px-4">
              Sign in to access your account, track orders, earn rewards, and more
            </Text>
          </View>

          {/* Sign In Button */}
          <TouchableOpacity
            onPress={() => router.push('/login')}
            className="bg-purple-600 rounded-xl py-4 px-6 mb-4 items-center shadow-sm"
            activeOpacity={0.85}
          >
            <Text className="text-white font-semibold text-lg">Sign In</Text>
          </TouchableOpacity>

          {/* Create Account Button */}
          <TouchableOpacity
            onPress={() => router.push('/signup')}
            className="bg-white border-2 border-purple-600 rounded-xl py-4 px-6 mb-6 items-center"
            activeOpacity={0.85}
          >
            <Text className="text-purple-600 font-semibold text-lg">Create Account</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // Authenticated layout (kept minimal)
  return (
    <View className="flex-1" style={{ backgroundColor: APP_SCREEN_BACKGROUND }}>
      <ScrollView
        className="flex-1 px-4 pt-6"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* User Info Card */}
        <View className="bg-white border border-gray-200 rounded-lg p-4 mb-4 shadow-sm">
          <View className="flex-row items-center mb-3">
            <View className="w-12 h-12 rounded-full bg-purple-100 items-center justify-center">
              <FontAwesome name="user" size={20} color="#7C3AED" />
            </View>
            <View className="ml-3 flex-1">
              <Text className="text-lg font-semibold text-gray-900">
                {user?.name || 'User'}
              </Text>
              <Text className="text-sm text-gray-600 mt-1">
                {user?.email || ''}
              </Text>
            </View>
          </View>
        </View>

        {/* Loyalty card with real points */}
        <View className="rounded-3xl overflow-hidden mb-6">
          <LinearGradient colors={["#A78BFA", "#C4B5FD"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20 }}>
            <Text className="text-white/90 text-base">Glow Points</Text>
            <Text className="text-white text-4xl font-extrabold mt-1">{loyaltyLoading ? '...' : balance?.balance || 0}</Text>
            <Text className="text-white/90 mt-3">{balance?.tier?.name || 'Level'}</Text>
          </LinearGradient>
        </View>

        {/* Account Menu */}
        <View className="mb-6">
          <Text className="text-lg font-semibold text-gray-900 mb-3">Account</Text>

          <TouchableOpacity onPress={() => router.push('/(tabs)/orders')} className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center shadow-sm mb-3">
            <View className="w-10 h-10 rounded-lg bg-blue-100 items-center justify-center">
              <FontAwesome name="shopping-bag" size={18} color="#3B82F6" />
            </View>
            <Text className="ml-3 text-gray-900 font-medium flex-1">My Orders</Text>
            <FontAwesome name="chevron-right" size={14} color="#9CA3AF" />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.push('/(tabs)/rewards')} className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center shadow-sm mb-3">
            <View className="w-10 h-10 rounded-lg bg-purple-100 items-center justify-center">
              <FontAwesome name="star" size={18} color="#8B5CF6" />
            </View>
            <Text className="ml-3 text-gray-900 font-medium flex-1">Rewards & Points</Text>
            <FontAwesome name="chevron-right" size={14} color="#9CA3AF" />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.push('/(tabs)/wishlist')} className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center shadow-sm mb-3">
            <View className="w-10 h-10 rounded-lg bg-pink-100 items-center justify-center">
              <FontAwesome name="heart" size={18} color="#EC4899" />
            </View>
            <Text className="ml-3 text-gray-900 font-medium flex-1">Wishlist</Text>
            <FontAwesome name="chevron-right" size={14} color="#9CA3AF" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={async () => {
              try {
                const Notifications = await import('expo-notifications');
                const { status } = await Notifications.getPermissionsAsync();
                if (status !== 'granted') {
                  const { status: newStatus } = await Notifications.requestPermissionsAsync();
                  if (newStatus === 'granted') {
                    Alert.alert('Success', 'Push notifications enabled!');
                  } else {
                    Alert.alert('Permission Denied', 'Please enable notifications in your device settings.');
                  }
                } else {
                  Alert.alert('Already Enabled', 'Push notifications are already enabled.');
                }
              } catch (error) {
                Alert.alert('Error', 'Unable to check notification permissions. Push notifications may not be available in Expo Go.');
              }
            }}
            className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center shadow-sm mb-3"
            activeOpacity={0.7}
          >
            <View className="w-10 h-10 rounded-lg bg-gray-100 items-center justify-center">
              <FontAwesome name="bell" size={18} color="#6B7280" />
            </View>
            <Text className="ml-3 text-gray-900 font-medium flex-1">Notifications</Text>
            <FontAwesome name="chevron-right" size={14} color="#9CA3AF" />
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <TouchableOpacity onPress={logout} className="bg-white border border-red-200 rounded-lg p-4 flex-row items-center shadow-sm mb-8">
          <View className="w-10 h-10 rounded-lg bg-red-100 items-center justify-center">
            <FontAwesome name="sign-out" size={18} color="#EF4444" />
          </View>
          <Text className="ml-3 text-red-600 font-medium flex-1">Logout</Text>
          <FontAwesome name="chevron-right" size={14} color="#EF4444" />
        </TouchableOpacity>

        {/* Recent activity (optional) */}
        {ledger.length > 0 && (
          <View className="mt-8">
            <Text className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</Text>
            <View className="bg-white border border-gray-200 rounded-lg shadow-sm">
              {ledger.slice(0, 5).map((item, index) => (
                <View key={item.id} className={`p-4 ${index < 4 ? 'border-b border-gray-100' : ''}`}>
                  <View className="flex-row items-center justify-between">
                    <View className="flex-1">
                      <Text className="text-gray-900 font-medium">{item.reason}</Text>
                      <Text className="text-gray-500 text-sm">{new Date(item.createdAt).toLocaleDateString()}</Text>
                    </View>
                    <Text className={`font-semibold ${item.delta > 0 ? 'text-green-600' : 'text-red-600'}`}>{item.delta > 0 ? '+' : ''}{item.delta} pts</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
