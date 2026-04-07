import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/hooks/useAuth';
import { useLoyaltyContext } from '@/context/LoyaltyContext';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import { getMyOrders } from '@/api/orders';
import { logger } from '@/utils/logger';
import Constants from 'expo-constants';
import { enablePushRegistration } from '@/hooks/usePushNotifications';

const TEXT = '#111827';
const MUTED = '#6B7280';
const BORDER = 'rgba(17, 24, 39, 0.1)';
const CARD = '#FFFFFF';
const ICON_BG = 'rgba(17, 24, 39, 0.06)';

const textBase = Platform.select({ android: { includeFontPadding: false } });

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_SCREEN_BACKGROUND },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: APP_SCREEN_BACKGROUND },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },
  heroCard: {
    backgroundColor: CARD,
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  avatarLg: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ICON_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 12,
    marginTop: 8,
    ...textBase,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
  },
  rowIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: ICON_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { marginLeft: 14, flex: 1, fontSize: 16, fontWeight: '600', color: TEXT, ...textBase },
  pointsCard: {
    backgroundColor: TEXT,
    borderRadius: 20,
    padding: 22,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 6,
  },
  pointsLabel: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.75)', letterSpacing: 0.4, ...textBase },
  pointsValue: {
    fontSize: 36,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 6,
    letterSpacing: -1,
    ...textBase,
  },
  pointsTier: { fontSize: 14, fontWeight: '500', color: 'rgba(255,255,255,0.8)', marginTop: 10, ...textBase },
  activityCard: {
    backgroundColor: CARD,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
    overflow: 'hidden',
  },
  activityRow: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(17, 24, 39, 0.06)',
  },
  guestTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: TEXT,
    textAlign: 'center',
    marginBottom: 10,
    letterSpacing: -0.4,
    ...textBase,
  },
  guestSub: {
    fontSize: 15,
    lineHeight: 22,
    color: MUTED,
    textAlign: 'center',
    paddingHorizontal: 8,
    ...textBase,
  },
  btnPrimary: {
    backgroundColor: TEXT,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
    marginBottom: 12,
  },
  btnPrimaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', ...textBase },
  btnSecondary: {
    backgroundColor: CARD,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
  },
  btnSecondaryText: { color: TEXT, fontSize: 16, fontWeight: '700', ...textBase },
  rowTrail: { fontSize: 16, fontWeight: '700', color: MUTED, marginRight: 8, ...textBase },
  rowSubtitle: { fontSize: 13, color: MUTED, marginTop: 4, ...textBase },
});

function MenuRow({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof FontAwesome>['name'];
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.row} activeOpacity={0.72}>
      <View style={styles.rowIcon}>
        <FontAwesome name={icon} size={18} color={TEXT} />
      </View>
      <Text style={styles.rowTitle}>{label}</Text>
      <FontAwesome name="chevron-right" size={12} color={MUTED} />
    </TouchableOpacity>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout, loading: authLoading } = useAuth();
  const { balance, ledger, refresh, loading: loyaltyLoading } = useLoyaltyContext();
  const [refreshing, setRefreshing] = useState(false);
  const [orderCount, setOrderCount] = useState<number | null>(null);
  const orderCountInFlightRef = React.useRef(false);

  const headerPadTop = Math.max(insets.top + 8, 48);

  const loadOrderCount = useCallback(async () => {
    if (orderCountInFlightRef.current) return;
    orderCountInFlightRef.current = true;
    if (!user) {
      setOrderCount(null);
      orderCountInFlightRef.current = false;
      return;
    }
    try {
      const res = await getMyOrders({ first: 50 });
      setOrderCount(res.orders?.length ?? 0);
    } catch (e) {
      logger.warn('[account] order count failed', e);
      setOrderCount(0);
    } finally {
      orderCountInFlightRef.current = false;
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadOrderCount();
    }, [loadOrderCount])
  );

  const onRefresh = async () => {
    if (user) {
      setRefreshing(true);
      await Promise.all([refresh(), loadOrderCount()]);
      setRefreshing(false);
    }
  };

  if (authLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={TEXT} />
        <Text style={{ marginTop: 12, fontSize: 15, color: MUTED, ...textBase }}>Loading account…</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              flexGrow: 1,
              justifyContent: 'center',
              paddingTop: headerPadTop,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ alignItems: 'center', marginBottom: 36 }}>
            <View style={[styles.avatarLg, { width: 80, height: 80, borderRadius: 40, marginBottom: 20 }]}>
              <FontAwesome name="user-circle" size={44} color={TEXT} />
            </View>
            <Text style={styles.guestTitle}>Welcome</Text>
            <Text style={styles.guestSub}>
              Sign in to track orders, save favorites, and earn rewards.
            </Text>
          </View>

          <TouchableOpacity onPress={() => router.push('/login')} style={styles.btnPrimary} activeOpacity={0.88}>
            <Text style={styles.btnPrimaryText}>Sign in</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.push('/signup')} style={styles.btnSecondary} activeOpacity={0.88}>
            <Text style={styles.btnSecondaryText}>Create account</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: headerPadTop }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TEXT} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heroCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={styles.avatarLg}>
              <FontAwesome name="user" size={22} color={TEXT} />
            </View>
            <View style={{ marginLeft: 16, flex: 1 }}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: '800',
                  color: TEXT,
                  letterSpacing: -0.3,
                  ...textBase,
                }}
                numberOfLines={1}
              >
                {user?.name || 'Member'}
              </Text>
              <Text style={{ fontSize: 14, color: MUTED, marginTop: 4, ...textBase }} numberOfLines={2}>
                {user?.email || ''}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.pointsCard}>
          <Text style={styles.pointsLabel}>GLOW POINTS</Text>
          <Text style={styles.pointsValue}>{loyaltyLoading ? '…' : balance?.balance ?? 0}</Text>
          <Text style={styles.pointsTier}>{balance?.tier?.name || 'Member'}</Text>
        </View>

        <Text style={styles.sectionLabel}>Account</Text>
        <TouchableOpacity
          onPress={() =>
            router.push({ pathname: '/(tabs)/orders', params: { from: 'two' } })
          }
          style={styles.row}
          activeOpacity={0.72}
        >
          <View style={styles.rowIcon}>
            <FontAwesome name="shopping-bag" size={18} color={TEXT} />
          </View>
          <Text style={styles.rowTitle}>My orders</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {orderCount === null ? (
              <ActivityIndicator size="small" color={MUTED} style={{ marginRight: 8 }} />
            ) : (
              <Text style={styles.rowTrail}>{orderCount === 0 ? '0' : String(orderCount)}</Text>
            )}
            <FontAwesome name="chevron-right" size={12} color={MUTED} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() =>
            Alert.alert(
              'Rewards',
              "We're working on this page — it's not ready yet. Check back soon."
            )
          }
          style={styles.row}
          activeOpacity={0.72}
        >
          <View style={styles.rowIcon}>
            <FontAwesome name="star" size={18} color={TEXT} />
          </View>
          <View style={{ flex: 1, marginLeft: 14, justifyContent: 'center' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: TEXT, ...textBase }}>Rewards</Text>
            <Text style={styles.rowSubtitle}>Coming soon</Text>
          </View>
          <FontAwesome name="chevron-right" size={12} color={MUTED} />
        </TouchableOpacity>

        <MenuRow icon="heart" label="Wishlist" onPress={() => router.push('/(tabs)/wishlist')} />

        <TouchableOpacity
          onPress={async () => {
            try {
              const Notifications = await import('expo-notifications');
              let { status } = await Notifications.getPermissionsAsync();
              if (status !== 'granted') {
                const req = await Notifications.requestPermissionsAsync();
                status = req.status;
              }
              if (status !== 'granted') {
                Alert.alert(
                  'Permission needed',
                  'Turn on notifications in your device settings if you want alerts from FaceShine.'
                );
                return;
              }

              const result = await enablePushRegistration();
              if (result) {
                Alert.alert(
                  'Notifications on',
                  "You're set up to receive updates on this device."
                );
              } else if (Constants.appOwnership === 'expo') {
                Alert.alert(
                  'Limited in Expo Go',
                  'Permission is on, but push only works in a development or store build. Install the full app to receive pushes.'
                );
              } else {
                Alert.alert(
                  "Couldn't register",
                  'Notifications are allowed, but this device could not be registered. Try again on a physical phone with the latest app build.'
                );
              }
            } catch (e) {
              logger.warn('[account] notifications', e);
              Alert.alert('Error', 'Something went wrong. Please try again.');
            }
          }}
          style={styles.row}
          activeOpacity={0.72}
        >
          <View style={styles.rowIcon}>
            <FontAwesome name="bell" size={18} color={TEXT} />
          </View>
          <Text style={styles.rowTitle}>Notifications</Text>
          <FontAwesome name="chevron-right" size={12} color={MUTED} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/settings')}
          style={styles.row}
          activeOpacity={0.72}
        >
          <View style={styles.rowIcon}>
            <FontAwesome name="cog" size={18} color={TEXT} />
          </View>
          <Text style={styles.rowTitle}>Settings</Text>
          <FontAwesome name="chevron-right" size={12} color={MUTED} />
        </TouchableOpacity>

        <Text style={styles.sectionLabel}>Session</Text>
        <TouchableOpacity
          onPress={logout}
          style={[styles.row, { borderColor: 'rgba(239, 68, 68, 0.35)', marginBottom: 24 }]}
          activeOpacity={0.72}
        >
          <View style={[styles.rowIcon, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
            <FontAwesome name="sign-out" size={18} color="#DC2626" />
          </View>
          <Text style={[styles.rowTitle, { color: '#DC2626' }]}>Log out</Text>
          <FontAwesome name="chevron-right" size={12} color="#DC2626" />
        </TouchableOpacity>

        {ledger.length > 0 ? (
          <View style={{ marginBottom: 24 }}>
            <Text style={styles.sectionLabel}>Recent activity</Text>
            <View style={styles.activityCard}>
              {ledger.slice(0, 5).map((item, index) => (
                <View
                  key={item.id}
                  style={[
                    styles.activityRow,
                    index === Math.min(ledger.length, 5) - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Text style={{ fontSize: 15, fontWeight: '600', color: TEXT, ...textBase }}>{item.reason}</Text>
                      <Text style={{ fontSize: 13, color: MUTED, marginTop: 4, ...textBase }}>
                        {new Date(item.createdAt).toLocaleDateString()}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: '700',
                        color: item.delta > 0 ? '#059669' : '#DC2626',
                        ...textBase,
                      }}
                    >
                      {item.delta > 0 ? '+' : ''}
                      {item.delta} pts
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
