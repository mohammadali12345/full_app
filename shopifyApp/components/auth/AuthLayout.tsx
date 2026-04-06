import type { ComponentProps, ReactNode } from 'react';
import {
    View,
    Text,
    TextInput,
    type TextInputProps,
    TouchableOpacity,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeaderBackButton } from '@/components/HeaderBackButton';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

export const AUTH_TEXT = '#111827';
export const AUTH_MUTED = '#6B7280';
const INPUT_INNER = '#F4F4F6';

const textBase = Platform.select({ android: { includeFontPadding: false } });

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: APP_SCREEN_BACKGROUND },
    kav: { flex: 1 },
    scrollContent: { flexGrow: 1, paddingBottom: 32 },
    gradient: {
        paddingHorizontal: 24,
        paddingBottom: 40,
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
    },
    backRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    wordmark: {
        fontSize: 15,
        fontWeight: '800',
        color: 'rgba(255,255,255,0.5)',
        letterSpacing: 2,
        textTransform: 'uppercase',
        marginBottom: 12,
        ...textBase,
    },
    heroTitle: {
        fontSize: 32,
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: -0.8,
        lineHeight: 38,
        ...textBase,
    },
    heroSub: {
        fontSize: 16,
        lineHeight: 24,
        color: 'rgba(255,255,255,0.72)',
        marginTop: 10,
        maxWidth: 320,
        ...textBase,
    },
    card: {
        marginTop: -28,
        marginHorizontal: 20,
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.08,
        shadowRadius: 24,
        elevation: 8,
    },
    fieldBlock: { marginBottom: 22 },
    fieldLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: AUTH_TEXT,
        marginBottom: 10,
        ...textBase,
    },
    inputShell: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: INPUT_INNER,
        borderRadius: 16,
        paddingHorizontal: 16,
        minHeight: 56,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: 'transparent',
    },
    inputShellError: {
        borderColor: '#FECACA',
        backgroundColor: '#FEF2F2',
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: AUTH_TEXT,
        paddingVertical: Platform.OS === 'ios' ? 16 : 12,
        marginLeft: 12,
        ...textBase,
    },
    fieldError: { color: '#DC2626', fontSize: 13, marginTop: 8, ...textBase },
    hint: {
        fontSize: 13,
        lineHeight: 19,
        color: AUTH_MUTED,
        marginTop: 4,
        marginBottom: 18,
        ...textBase,
    },
    bannerError: {
        backgroundColor: '#FEF2F2',
        padding: 14,
        borderRadius: 14,
        marginBottom: 16,
    },
    bannerErrorText: { color: '#B91C1C', fontSize: 14, lineHeight: 20, ...textBase },
    btnPrimary: {
        backgroundColor: AUTH_TEXT,
        borderRadius: 16,
        minHeight: 56,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 8,
        shadowColor: AUTH_TEXT,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 6,
    },
    btnPrimaryDisabled: { opacity: 0.45 },
    btnPrimaryLabel: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', ...textBase },
    linkRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 24,
        paddingVertical: 8,
    },
    linkMuted: { fontSize: 15, color: AUTH_MUTED, ...textBase },
    linkBold: { fontSize: 15, fontWeight: '700', color: AUTH_TEXT, marginLeft: 6, ...textBase },
});

type ShellProps = {
    title: string;
    subtitle: string;
    children: ReactNode;
    onBack: () => void;
};

export function AuthScreenShell({ title, subtitle, children, onBack }: ShellProps) {
    const insets = useSafeAreaInsets();
    const top = Math.max(insets.top, 16);

    return (
        <View style={styles.root}>
            <KeyboardAvoidingView
                style={styles.kav}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContent}
                >
                    <LinearGradient
                        colors={['#1F2937', '#111827']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.gradient, { paddingTop: top + 8 }]}
                    >
                        <View style={styles.backRow}>
                            <HeaderBackButton
                                onPress={onBack}
                                iconColor="#FFFFFF"
                                iconSize={24}
                                style={{ marginLeft: -12, minWidth: 52, minHeight: 52 }}
                            />
                        </View>
                        <Text style={styles.wordmark}>basket.</Text>
                        <Text style={styles.heroTitle}>{title}</Text>
                        <Text style={styles.heroSub}>{subtitle}</Text>
                    </LinearGradient>

                    <View style={styles.card}>{children}</View>
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}

type FieldProps = {
    label: string;
    icon: ComponentProps<typeof Ionicons>['name'];
    error?: string | null;
} & TextInputProps;

export function AuthField({ label, icon, error, style, ...inputProps }: FieldProps) {
    return (
        <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>{label}</Text>
            <View style={[styles.inputShell, error ? styles.inputShellError : null]}>
                <Ionicons name={icon} size={22} color={error ? '#DC2626' : AUTH_MUTED} />
                <TextInput
                    placeholderTextColor="#9CA3AF"
                    style={[styles.input, style]}
                    {...inputProps}
                />
            </View>
            {error ? <Text style={styles.fieldError}>{error}</Text> : null}
        </View>
    );
}

type PrimaryBtnProps = {
    label: string;
    onPress: () => void;
    loading?: boolean;
    disabled?: boolean;
};

export function AuthPrimaryButton({ label, onPress, loading, disabled }: PrimaryBtnProps) {
    const off = disabled || loading;
    return (
        <TouchableOpacity
            onPress={onPress}
            disabled={off}
            activeOpacity={0.88}
            style={[styles.btnPrimary, off && styles.btnPrimaryDisabled]}
        >
            {loading ? (
                <ActivityIndicator color="#fff" size="small" />
            ) : (
                <Text style={styles.btnPrimaryLabel}>{label}</Text>
            )}
        </TouchableOpacity>
    );
}

type TextLinkProps = {
    muted: string;
    action: string;
    onPress: () => void;
};

export function AuthFooterLink({ muted, action, onPress }: TextLinkProps) {
    return (
        <TouchableOpacity onPress={onPress} style={styles.linkRow} activeOpacity={0.7}>
            <Text style={styles.linkMuted}>{muted}</Text>
            <Text style={styles.linkBold}>{action}</Text>
        </TouchableOpacity>
    );
}

export function AuthErrorBanner({ message }: { message: string }) {
    return (
        <View style={styles.bannerError}>
            <Text style={styles.bannerErrorText}>{message}</Text>
        </View>
    );
}

export function AuthHint({ children }: { children: string }) {
    return <Text style={styles.hint}>{children}</Text>;
}
