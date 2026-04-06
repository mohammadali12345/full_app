import React from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    Alert,
    Linking,
    StyleSheet,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/hooks/useAuth';
import { ENV } from '@/config/env';
import { HeaderBackButton } from '@/components/HeaderBackButton';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

const TEXT = '#111827';
const MUTED = '#6B7280';
const BORDER = 'rgba(17, 24, 39, 0.1)';

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: APP_SCREEN_BACKGROUND },
    header: {
        paddingHorizontal: 16,
        paddingBottom: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: BORDER,
        backgroundColor: APP_SCREEN_BACKGROUND,
    },
    title: { fontSize: 28, fontWeight: '800', color: TEXT, letterSpacing: -0.4 },
    sectionLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: MUTED,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        marginBottom: 10,
        marginTop: 4,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderRadius: 16,
        marginBottom: 10,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: BORDER,
    },
    rowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    iconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(17, 24, 39, 0.06)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    rowTitle: { marginLeft: 14, fontSize: 16, fontWeight: '600', color: TEXT, flex: 1 },
});

async function openLegalUrl(url: string, label: string) {
    try {
        await WebBrowser.openBrowserAsync(url);
    } catch {
        const ok = await Linking.canOpenURL(url);
        if (ok) await Linking.openURL(url);
        else
            Alert.alert(
                'Unable to open',
                `Could not open ${label}. Check your connection or policy URLs in app config.`
            );
    }
}

export default function SettingsScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { user, logout } = useAuth();

    const headerTop = Math.max(insets.top + 8, 48);

    return (
        <View style={styles.screen}>
            <View style={[styles.header, { paddingTop: headerTop }]}>
                <HeaderBackButton
                    onPress={() => {
                        if (router.canGoBack()) router.back();
                    }}
                    iconColor={TEXT}
                    style={{ marginLeft: -8, marginBottom: 12 }}
                />
                <Text style={styles.title}>Settings</Text>
            </View>

            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 }}
                showsVerticalScrollIndicator={false}
            >
                <Text style={styles.sectionLabel}>Legal</Text>
                <TouchableOpacity
                    onPress={() => openLegalUrl(ENV.PRIVACY_POLICY_URL, 'Privacy Policy')}
                    style={styles.row}
                    activeOpacity={0.72}
                >
                    <View style={styles.rowLeft}>
                        <View style={styles.iconBox}>
                            <FontAwesome name="lock" size={18} color={TEXT} />
                        </View>
                        <Text style={styles.rowTitle}>Privacy Policy</Text>
                    </View>
                    <FontAwesome name="external-link" size={14} color={MUTED} />
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => openLegalUrl(ENV.TERMS_URL, 'Terms of Service')}
                    style={[styles.row, { marginBottom: 24 }]}
                    activeOpacity={0.72}
                >
                    <View style={styles.rowLeft}>
                        <View style={styles.iconBox}>
                            <FontAwesome name="file-text-o" size={18} color={TEXT} />
                        </View>
                        <Text style={styles.rowTitle}>Terms of Service</Text>
                    </View>
                    <FontAwesome name="external-link" size={14} color={MUTED} />
                </TouchableOpacity>

                {user ? (
                    <>
                        <Text style={styles.sectionLabel}>Preferences</Text>
                        <TouchableOpacity
                            onPress={async () => {
                                try {
                                    const Notifications = await import('expo-notifications');
                                    const { status } = await Notifications.getPermissionsAsync();
                                    if (status !== 'granted') {
                                        const { status: newStatus } =
                                            await Notifications.requestPermissionsAsync();
                                        if (newStatus === 'granted') {
                                            Alert.alert('Success', 'Push notifications enabled!');
                                        } else {
                                            Alert.alert(
                                                'Permission denied',
                                                'Enable notifications in device settings.'
                                            );
                                        }
                                    } else {
                                        Alert.alert('Already enabled', 'Push notifications are on.');
                                    }
                                } catch {
                                    Alert.alert(
                                        'Unavailable',
                                        'Notifications may be limited in Expo Go.'
                                    );
                                }
                            }}
                            style={styles.row}
                            activeOpacity={0.72}
                        >
                            <View style={styles.rowLeft}>
                                <View style={styles.iconBox}>
                                    <FontAwesome name="bell" size={18} color={TEXT} />
                                </View>
                                <Text style={styles.rowTitle}>Notifications</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={12} color={MUTED} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={logout}
                            style={[
                                styles.row,
                                {
                                    marginTop: 8,
                                    borderColor: 'rgba(239, 68, 68, 0.35)',
                                },
                            ]}
                            activeOpacity={0.72}
                        >
                            <View style={styles.rowLeft}>
                                <View style={[styles.iconBox, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
                                    <FontAwesome name="sign-out" size={18} color="#DC2626" />
                                </View>
                                <Text style={[styles.rowTitle, { color: '#DC2626' }]}>Log out</Text>
                            </View>
                            <FontAwesome name="chevron-right" size={12} color="#DC2626" />
                        </TouchableOpacity>
                    </>
                ) : (
                    <View style={{ alignItems: 'center', paddingVertical: 48 }}>
                        <FontAwesome name="user-circle" size={64} color="#D1D5DB" />
                        <Text style={{ fontSize: 18, fontWeight: '700', color: TEXT, marginTop: 16 }}>
                            Sign in required
                        </Text>
                        <Text style={{ fontSize: 15, color: MUTED, textAlign: 'center', marginTop: 8 }}>
                            Sign in to manage notification preferences and your account.
                        </Text>
                        <TouchableOpacity
                            onPress={() => router.push('/login')}
                            style={{
                                marginTop: 24,
                                backgroundColor: TEXT,
                                paddingHorizontal: 28,
                                paddingVertical: 14,
                                borderRadius: 14,
                            }}
                            activeOpacity={0.88}
                        >
                            <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '700' }}>Sign in</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>
        </View>
    );
}
