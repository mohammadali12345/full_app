import { View, Text, Image, TouchableOpacity, ScrollView, StatusBar, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/hooks/useAuth';
import { getBalance } from '@/api/loyalty';
import { getMyOrders } from '@/api/orders';
import { PointsBalance } from '@/types/loyalty';
import { logger } from '@/utils/logger';
import '../global.css';

// User profile data type
type UserProfile = { 
    name?: string; 
    email?: string; 
    points?: number; 
    tier?: string;
    ordersCount?: number;
} | null;

export default function Profile() {
    const router = useRouter();
    const [user, setUser] = useState<UserProfile>(null);
    const [loading, setLoading] = useState(true);
    const insets = useSafeAreaInsets();
    const { user: authUser, logout } = useAuth();

    useEffect(() => {
        const loadProfileData = async () => {
            if (!authUser) {
                setUser(null);
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                // Fetch loyalty balance and orders in parallel
                const [balanceData, ordersData] = await Promise.all([
                    getBalance().catch(err => {
                        logger.error('[Profile] Error fetching balance:', err);
                        return null;
                    }),
                    getMyOrders({ first: 1 }).catch(err => {
                        logger.error('[Profile] Error fetching orders:', err);
                        return { orders: [] };
                    })
                ]);

                const points = balanceData?.balance ?? 0;
                const tier = balanceData?.tier?.name ?? 'Glow Ready';
                const ordersCount = ordersData?.orders?.length ?? 0;

                setUser({
                    name: authUser.name || undefined,
                    email: authUser.email || undefined,
                    points,
                    tier,
                    ordersCount,
                });
            } catch (error) {
                logger.error('[Profile] Error loading profile data:', error);
                // Set basic user data from auth even if API calls fail
                setUser({
                    name: authUser.name || undefined,
                    email: authUser.email || undefined,
                    points: 0,
                    tier: 'Glow Ready',
                    ordersCount: 0,
                });
            } finally {
                setLoading(false);
            }
        };

        loadProfileData();
    }, [authUser]);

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
        <View style={[styles.container, { paddingTop: insets.top + 100 }]}>
            <StatusBar barStyle="dark-content" backgroundColor="white" />
            <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
                {/* Loyalty Card */}
                <View style={styles.loyaltyCard}>
                    <LinearGradient
                        colors={["#A78BFA", "#C4B5FD"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.loyaltyGradient}
                    >
                        <View style={styles.loyaltyContent}>
                            <View style={styles.loyaltyLeft}>
                                <Text style={styles.loyaltySubtitle}>Glow Points</Text>
                        <Text style={styles.loyaltyPoints}>
                            {loading ? '...' : (user?.points ?? 0)}
                        </Text>
                        <Text style={styles.loyaltyWelcome}>
                            {authUser 
                                ? `Welcome, ${authUser.name || authUser.email?.split('@')[0] || 'User'}`
                                : 'Sign in to earn points'
                            }
                        </Text>
                        {user?.tier && (
                            <Text style={[styles.loyaltyWelcome, { marginTop: 4, fontSize: 14 }]}>
                                {user.tier}
                            </Text>
                        )}
                            </View>
                            <View style={styles.loyaltyIcon}>
                                <FontAwesome name="star" size={20} color="#FFFFFF" />
                            </View>
                        </View>

                        {/* Sign in Button - Only show if not authenticated */}
                        {!authUser && (
                            <TouchableOpacity
                                activeOpacity={0.8}
                                onPress={() => router.push('/login')}
                                style={styles.signInButton}
                            >
                                <Text style={styles.signInText}>SIGN IN</Text>
                            </TouchableOpacity>
                        )}
                    </LinearGradient>
                </View>

                {/* Stats Row */}
                {loading ? (
                    <View style={styles.statsRow}>
                        <View className="flex-1 bg-gray-100 rounded-2xl px-6 py-8 items-center justify-center">
                            <ActivityIndicator size="small" color="#7C3AED" />
                        </View>
                        <View style={{ width: 12 }} />
                        <View className="flex-1 bg-gray-100 rounded-2xl px-6 py-8 items-center justify-center">
                            <ActivityIndicator size="small" color="#7C3AED" />
                        </View>
                    </View>
                ) : (
                    <View style={styles.statsRow}>
                        <StatTile label="Orders" value={user?.ordersCount ?? 0} />
                        <View style={{ width: 12 }} />
                        <StatTile label="Points" value={user?.points ?? 0} />
                    </View>
                )}

                {/* Badges */}
                <View style={styles.badgesContainer}>
                    <View style={styles.badgesRow}>
                        <Badge label="Glow Ready" />
                        <Badge label="Glow Up" />
                        <Badge label="Glow Pro" />
                        <Badge label="Glow Expert" />
                    </View>
                    <View style={styles.badgeDivider} />
                </View>

                {/* Action Rows - Show all options for now */}
                {false ? (
                    // Not authenticated - show sign in options
                    <>
                        <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => router.push('/login')}
                            style={styles.actionRow}
                        >
                            <View style={styles.actionRowLeft}>
                                <View style={styles.actionIcon}>
                                    <FontAwesome name="user-o" size={18} color="#111" />
                                </View>
                                <Text style={styles.actionText}>Sign in</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => router.push('/signup')}
                            style={styles.actionRow}
                        >
                            <View style={styles.actionRowLeft}>
                                <View style={styles.actionIcon}>
                                    <FontAwesome name="user-plus" size={18} color="#111" />
                                </View>
                                <Text style={styles.actionText}>Create Account</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => router.push('/login')}
                            style={[styles.actionRow, styles.lastActionRow]}
                        >
                            <View style={styles.actionRowLeft}>
                                <View style={styles.actionIcon}>
                                    <FontAwesome name="cog" size={18} color="#111" />
                                </View>
                                <Text style={styles.actionText}>Settings</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>
                    </>
                ) : (
                    // Authenticated - show user options
                    <>
                        <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => router.push('/(tabs)/wishlist')}
                            style={styles.actionRow}
                        >
                            <View style={styles.actionRowLeft}>
                                <View style={styles.actionIcon}>
                                    <FontAwesome name="heart" size={18} color="#111" />
                                </View>
                                <Text style={styles.actionText}>My Wishlist</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => router.push('/(tabs)/cart')}
                            style={styles.actionRow}
                        >
                            <View style={styles.actionRowLeft}>
                                <View style={styles.actionIcon}>
                                    <FontAwesome name="shopping-cart" size={18} color="#111" />
                                </View>
                                <Text style={styles.actionText}>My Cart</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => router.push('/settings')}
                            style={styles.actionRow}
                        >
                            <View style={styles.actionRowLeft}>
                                <View style={styles.actionIcon}>
                                    <FontAwesome name="cog" size={18} color="#111" />
                                </View>
                                <Text style={styles.actionText}>Settings</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => router.push('/orders')}
                            style={styles.actionRow}
                        >
                            <View style={styles.actionRowLeft}>
                                <View style={styles.actionIcon}>
                                    <FontAwesome name="shopping-bag" size={18} color="#111" />
                                </View>
                                <Text style={styles.actionText}>My Orders</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={logout}
                            style={[styles.actionRow, styles.lastActionRow]}
                        >
                            <View style={styles.actionRowLeft}>
                                <View style={styles.actionIcon}>
                                    <FontAwesome name="sign-out" size={18} color="#111" />
                                </View>
                                <Text style={styles.actionText}>Logout</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={14} color="#888" />
                        </TouchableOpacity>
                    </>
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: 'white',
    },
    scrollView: {
        flex: 1,
        backgroundColor: 'white',
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingBottom: 100,
    },
    loyaltyCard: {
        borderRadius: 24,
        overflow: 'hidden',
        marginBottom: 24,
    },
    loyaltyGradient: {
        padding: 20,
    },
    loyaltyContent: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
    },
    loyaltyLeft: {
        flex: 1,
    },
    loyaltySubtitle: {
        color: 'rgba(255, 255, 255, 0.9)',
        fontSize: 16,
    },
    loyaltyPoints: {
        color: 'white',
        fontSize: 36,
        fontWeight: '800',
        marginTop: 4,
    },
    loyaltyWelcome: {
        color: 'rgba(255, 255, 255, 0.9)',
        marginTop: 12,
        fontSize: 16,
    },
    loyaltyIcon: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    signInButton: {
        marginTop: 24,
        alignSelf: 'flex-start',
        backgroundColor: 'black',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 12,
    },
    signInText: {
        color: 'white',
        fontWeight: '600',
        fontSize: 16,
    },
    statsRow: {
        flexDirection: 'row',
        marginBottom: 24,
    },
    badgesContainer: {
        alignItems: 'center',
        marginBottom: 24,
    },
    badgesRow: {
        flexDirection: 'row',
    },
    badgeDivider: {
        height: 1,
        backgroundColor: '#E5E7EB',
        width: '100%',
        marginTop: 16,
    },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'white',
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderRadius: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    lastActionRow: {
        marginBottom: 40,
    },
    actionRowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    actionIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#F3F4F6',
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionText: {
        marginLeft: 12,
        fontSize: 16,
        fontWeight: '600',
        color: '#111',
    },
});
