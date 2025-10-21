import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useLoyaltyContext } from '@/context/LoyaltyContext';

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
      <View className="flex-1 justify-center items-center bg-white">
        <Text className="text-gray-500">Loading...</Text>
      </View>
    );
  }

  // Unauthenticated layout — match the provided design
  if (!user) {
    return (
      <View className="flex-1 bg-white">
        <ScrollView className="flex-1 px-4 pt-6">
          {/* Loyalty Card */}
          <View className="rounded-3xl overflow-hidden mb-6">
            <LinearGradient
              colors={["#A78BFA", "#C4B5FD"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ padding: 20 }}
            >
              <View className="flex-row items-start justify-between">
                <View>
                  <Text className="text-white/90 text-base">Glow Points</Text>
                  <Text className="text-white text-4xl font-extrabold mt-1">0</Text>
                  <Text className="text-white/90 mt-3">Level</Text>
                </View>
                <View className="w-12 h-12 rounded-full bg-white/20 items-center justify-center">
                  <FontAwesome name="star" size={20} color="#FFFFFF" />
                </View>
              </View>

              <TouchableOpacity
                onPress={() => router.push('/login')}
                className="mt-6 self-start bg-black px-5 py-3 rounded-xl"
                activeOpacity={0.85}
              >
                <Text className="text-white font-semibold">SIGN IN</Text>
              </TouchableOpacity>
            </LinearGradient>
          </View>

          {/* Stats Row */}
          <View className="flex-row mb-6">
            <View className="flex-1 bg-gray-100 rounded-2xl px-6 py-8 items-center justify-center">
              <Text className="text-4xl font-bold text-black">0</Text>
              <Text className="mt-2 text-base text-gray-700">Orders</Text>
            </View>
            <View style={{ width: 12 }} />
            <View className="flex-1 bg-gray-100 rounded-2xl px-6 py-8 items-center justify-center">
              <Text className="text-4xl font-bold text-black">0</Text>
              <Text className="mt-2 text-base text-gray-700">Points</Text>
            </View>
          </View>

          {/* Badges Row */}
          <View className="items-center mb-6">
            <View className="flex-row">
              {["Glow Ready", "Glow Up", "Glow Pro", "Glow Expert"].map((label) => (
                <View key={label} className="items-center mx-2">
                  <View className="w-14 h-14 rounded-full bg-purple-100 items-center justify-center">
                    <FontAwesome name="star-o" size={20} color="#7C3AED" />
                  </View>
                  <Text className="text-xs text-gray-600 mt-2">{label}</Text>
                </View>
              ))}
            </View>
            <View className="h-[1px] bg-gray-200 w-full mt-4" />
          </View>

          {/* Action Rows */}
          <TouchableOpacity
            onPress={() => router.push('/login')}
            className="flex-row items-center justify-between bg-white px-4 py-4 rounded-2xl mb-3 border border-gray-200"
            activeOpacity={0.85}
          >
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-xl bg-gray-100 items-center justify-center">
                <FontAwesome name="user-o" size={18} color="#111" />
              </View>
              <Text className="ml-3 text-base font-semibold">Sign in</Text>
            </View>
            <FontAwesome name="chevron-right" size={14} color="#888" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/signup')}
            className="flex-row items-center justify-between bg-white px-4 py-4 rounded-2xl mb-3 border border-gray-200"
            activeOpacity={0.85}
          >
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-xl bg-gray-100 items-center justify-center">
                <FontAwesome name="user-plus" size={18} color="#111" />
              </View>
              <Text className="ml-3 text-base font-semibold">Create Account</Text>
            </View>
            <FontAwesome name="chevron-right" size={14} color="#888" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/settings')}
            className="flex-row items-center justify-between bg-white px-4 py-4 rounded-2xl mb-10 border border-gray-200"
            activeOpacity={0.85}
          >
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-xl bg-gray-100 items-center justify-center">
                <FontAwesome name="cog" size={18} color="#111" />
              </View>
              <Text className="ml-3 text-base font-semibold">Settings</Text>
            </View>
            <FontAwesome name="chevron-right" size={14} color="#888" />
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // Authenticated layout (kept minimal)
  return (
    <View className="flex-1 bg-white">
      <ScrollView
        className="flex-1 px-4 pt-6"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Loyalty card with real points */}
        <View className="rounded-3xl overflow-hidden mb-6">
          <LinearGradient colors={["#A78BFA", "#C4B5FD"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20 }}>
            <Text className="text-white/90 text-base">Glow Points</Text>
            <Text className="text-white text-4xl font-extrabold mt-1">{loyaltyLoading ? '...' : balance?.balance || 0}</Text>
            <Text className="text-white/90 mt-3">Level</Text>
          </LinearGradient>
        </View>

        {/* Simple menu incl. logout */}
        <TouchableOpacity onPress={() => router.push('/(tabs)/orders')} className="bg-white border border-gray-200 rounded-lg p-4 flex-row items-center shadow-sm mb-3">
          <FontAwesome name="shopping-bag" size={20} color="#6B7280" />
          <Text className="ml-3 text-gray-900 font-medium">My Orders</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={logout} className="bg-white border border-red-200 rounded-lg p-4 flex-row items-center shadow-sm">
          <FontAwesome name="sign-out" size={20} color="#EF4444" />
          <Text className="ml-3 text-red-600 font-medium">Logout</Text>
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
