import React, { useState } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import {
    AuthScreenShell,
    AuthField,
    AuthPrimaryButton,
    AuthFooterLink,
    AuthErrorBanner,
    AUTH_MUTED,
} from '@/components/auth/AuthLayout';

export default function LoginScreen() {
    const { login, loading } = useAuth();
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [emailError, setEmailError] = useState<string | null>(null);
    const [passwordError, setPasswordError] = useState<string | null>(null);

    const validateEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

    const validateForm = (): boolean => {
        let ok = true;
        setEmailError(null);
        setPasswordError(null);
        setError(null);

        if (!email.trim()) {
            setEmailError('Email is required');
            ok = false;
        } else if (!validateEmail(email)) {
            setEmailError('Enter a valid email');
            ok = false;
        }

        if (!password.trim()) {
            setPasswordError('Password is required');
            ok = false;
        }

        return ok;
    };

    const normalizeError = (e: any): string => {
        const msg = (e?.message || '').toLowerCase();
        if (e?.status === 401 || msg.includes('invalid credentials') || msg.includes('unauthorized')) {
            return 'Wrong email or password. Try again.';
        }
        if (!msg) return 'Something went wrong. Try again.';
        if (msg.includes('network') || msg.includes('fetch')) {
            return 'Check your connection and try again.';
        }
        if (msg.includes('404') || msg.includes('not found')) {
            return 'No account found for this email.';
        }
        if (e?.status === 429) {
            return e?.message || 'Too many attempts. Please wait and try again.';
        }
        if (e?.status === 403) {
            return e?.message || 'Sign in is disabled for this account.';
        }
        if (msg.includes('500') || msg.includes('server')) {
            return 'Server busy. Try again in a moment.';
        }
        return e?.message || 'Login failed.';
    };

    const onSubmit = async () => {
        if (loading || !validateForm()) return;
        try {
            await login(email.trim().toLowerCase(), password);
            router.replace('/(tabs)/two');
        } catch (e: any) {
            setError(normalizeError(e));
        }
    };

    const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

    return (
        <AuthScreenShell
            title="Welcome back"
            subtitle="Sign in to sync orders, rewards, and your wishlist."
            onBack={goBack}
        >
            {error ? <AuthErrorBanner message={error} /> : null}

            <AuthField
                label="Email"
                icon="mail-outline"
                value={email}
                onChangeText={(t) => {
                    setEmail(t);
                    if (emailError) setEmailError(null);
                }}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                placeholder="you@example.com"
                error={emailError}
            />

            <AuthField
                label="Password"
                icon="lock-closed-outline"
                value={password}
                onChangeText={(t) => {
                    setPassword(t);
                    if (passwordError) setPasswordError(null);
                }}
                secureTextEntry
                textContentType="password"
                autoComplete="password"
                placeholder="Your password"
                error={passwordError}
            />

            <TouchableOpacity
                onPress={() =>
                    router.push(
                        (validateEmail(email)
                            ? `/forgot-password?email=${encodeURIComponent(email.trim().toLowerCase())}`
                            : '/forgot-password') as Href
                    )
                }
                style={styles.forgotLink}
                activeOpacity={0.7}
            >
                <Text style={styles.forgotLinkText}>Forgot password?</Text>
            </TouchableOpacity>

            <AuthPrimaryButton
                label="Sign in"
                onPress={onSubmit}
                loading={loading}
                disabled={!email.trim() || !password.trim()}
            />

            <AuthFooterLink
                muted="New here?"
                action="Create account"
                onPress={() => router.push('/signup')}
            />
        </AuthScreenShell>
    );
}

const styles = StyleSheet.create({
    forgotLink: { alignSelf: 'flex-end', marginTop: -8, marginBottom: 8 },
    forgotLinkText: { fontSize: 14, fontWeight: '600', color: AUTH_MUTED },
});
