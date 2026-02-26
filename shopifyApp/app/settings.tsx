import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';

export default function SettingsScreen() {
    const router = useRouter();
    const { user, logout } = useAuth();

    return (
        <View className="flex-1 bg-white">
            <View className="px-4 pt-12 pb-4 border-b border-gray-200">
                <TouchableOpacity
                    onPress={() => {
                        requestAnimationFrame(() => {
                            if (router.canGoBack()) {
                                router.back();
                            } else {
                                router.push('/(tabs)/');
                            }
                        });
                    }}
                    className="w-10 h-10 rounded-full bg-gray-100 items-center justify-center mb-4"
                    activeOpacity={0.3}
                >
                    <FontAwesome name="arrow-left" size={28} color="#374151" />
                </TouchableOpacity>
                <Text className="text-2xl font-bold text-gray-900">Settings</Text>
            </View>

            <ScrollView className="flex-1 px-4 pt-6">
                {user ? (
                    <>
                        {/* User Info */}
                        <View className="bg-white border border-gray-200 rounded-2xl p-4 mb-6">
                            <View className="flex-row items-center">
                                <View className="w-12 h-12 rounded-full bg-purple-100 items-center justify-center">
                                    <FontAwesome name="user" size={20} color="#7C3AED" />
                                </View>
                                <View className="ml-4">
                                    <Text className="text-lg font-semibold text-gray-900">{user.name || 'User'}</Text>
                                    <Text className="text-gray-500">{user.email}</Text>
                                </View>
                            </View>
                        </View>

                        {/* Settings Options */}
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
                            className="flex-row items-center justify-between bg-white px-4 py-4 rounded-2xl mb-3 border border-gray-200"
                            activeOpacity={0.7}
                        >
                            <View className="flex-row items-center">
                                <View className="w-10 h-10 rounded-xl bg-gray-100 items-center justify-center">
                                    <FontAwesome name="bell" size={18} color="#111" />
                                </View>
                                <Text className="ml-3 text-base font-semibold">Notifications</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>


                        <TouchableOpacity
                            onPress={logout}
                            className="flex-row items-center justify-between bg-white px-4 py-4 rounded-2xl mb-10 border border-red-200"
                        >
                            <View className="flex-row items-center">
                                <View className="w-10 h-10 rounded-xl bg-red-100 items-center justify-center">
                                    <FontAwesome name="sign-out" size={18} color="#EF4444" />
                                </View>
                                <Text className="ml-3 text-base font-semibold text-red-600">Logout</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#EF4444" />
                        </TouchableOpacity>
                    </>
                ) : (
                    <View className="items-center justify-center py-20">
                        <FontAwesome name="user-circle" size={64} color="#D1D5DB" />
                        <Text className="text-lg font-semibold text-gray-900 mt-4">Please sign in</Text>
                        <Text className="text-gray-500 text-center mt-2">Sign in to access your settings</Text>
                        <TouchableOpacity
                            onPress={() => router.push('/login')}
                            className="bg-purple-600 px-6 py-3 rounded-xl mt-6"
                        >
                            <Text className="text-white font-semibold">Sign In</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>
        </View>
    );
}
