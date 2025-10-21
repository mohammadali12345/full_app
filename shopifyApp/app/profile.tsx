import { View, Text, Image, TouchableOpacity, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import '../global.css';

// Simple user type; replace with real user data when auth is wired
type User = { name?: string; email?: string; points?: number; level?: string } | null;

export default function Profile() {
    const router = useRouter();
    const [user, setUser] = useState<User>(null);

    useEffect(() => {
        // TODO: Replace with real endpoint
        setUser(null); // not signed-in state to match screenshot
    }, []);

    // Small reusable tile
    const StatTile = ({ label, value }: { label: string; value: string | number }) => (
        <View className="flex-1 bg-gray-100 rounded-2xl px-6 py-8 items-center justify-center">
            <Text className="text-4xl font-bold text-black">{value}</Text>
            <Text className="mt-2 text-base text-gray-700">{label}</Text>
        </View>
    );

    // Small badge icon placeholder
    const Badge = ({ label }: { label: string }) => (
        <View className="items-center mx-2">
            <View className="w-14 h-14 rounded-full bg-purple-100 items-center justify-center">
                <FontAwesome name="star-o" size={20} color="#7C3AED" />
            </View>
            <Text className="text-xs text-gray-600 mt-2">{label}</Text>
        </View>
    );

    return (
        <ScrollView className="flex-1 bg-white px-4 pt-6">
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
                            <Text className="text-white text-4xl font-extrabold mt-1">{user?.points ?? 0}</Text>
                            <Text className="text-white/90 mt-3">Level</Text>
                        </View>
                        <View className="w-12 h-12 rounded-full bg-white/20 items-center justify-center">
                            <FontAwesome name="star" size={20} color="#FFFFFF" />
                        </View>
                    </View>

                    {/* Sign in Button */}
                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => router.push('/login')}
                        className="mt-6 self-start bg-black px-5 py-3 rounded-xl"
                    >
                        <Text className="text-white font-semibold">SIGN IN</Text>
                    </TouchableOpacity>
                </LinearGradient>
            </View>

            {/* Stats Row */}
            <View className="flex-row mb-6">
                <StatTile label="Orders" value={0} />
                <View style={{ width: 12 }} />
                <StatTile label="Points" value={user?.points ?? 0} />
            </View>

            {/* Badges */}
            <View className="items-center mb-6">
                <View className="flex-row">
                    <Badge label="Glow Ready" />
                    <Badge label="Glow Up" />
                    <Badge label="Glow Pro" />
                    <Badge label="Glow Expert" />
                </View>
                <View className="h-[1px] bg-gray-200 w-full mt-4" />
            </View>

            {/* Action Rows */}
            <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => router.push('/login')}
                className="flex-row items-center justify-between bg-white px-4 py-4 rounded-2xl mb-3 border border-gray-200"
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
                activeOpacity={0.8}
                onPress={() => router.push('/signup')}
                className="flex-row items-center justify-between bg-white px-4 py-4 rounded-2xl mb-3 border border-gray-200"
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
                activeOpacity={0.8}
                onPress={() => router.push('/settings')}
                className="flex-row items-center justify-between bg-white px-4 py-4 rounded-2xl mb-10 border border-gray-200"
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
    );
}
