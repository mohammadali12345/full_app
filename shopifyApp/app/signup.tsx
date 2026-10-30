import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import type { ApiRequestError } from '@/api/http';
import {
    AuthScreenShell,
    AuthField,
    AuthPrimaryButton,
    AuthFooterLink,
    AuthErrorBanner,
    AuthHint,
    AUTH_TEXT,
    AUTH_MUTED,
} from '@/components/auth/AuthLayout';

function mapSignupError(e: unknown): string {
    const status = (e as ApiRequestError)?.status;
    const msg = (e instanceof Error ? e.message : '').trim();
    if (status === 409 || msg.toLowerCase().includes('already registered')) {
        return 'EXISTING_ACCOUNT';
    }
    if (status === 403) {
        return msg || 'This account cannot be created. Sign in may be disabled.';
    }
    if (status === 429) {
        return msg || 'Too many attempts. Please wait and try again.';
    }
    if (status === 400 || status === 422) {
        return msg || 'Please check your details and try again.';
    }
    if (status === 500) {
        return 'Server busy. Try again shortly.';
    }
    if (msg.toLowerCase().includes('network') || msg.toLowerCase().includes('connection')) {
        return 'Check your connection and try again.';
    }
    return msg || 'Signup failed.';
}

export default function SignupScreen() {
    const router = useRouter();
    const { signup } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [emailError, setEmailError] = useState<string | null>(null);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);
    const [nameError, setNameError] = useState<string | null>(null);
    const [existingAccountHelp, setExistingAccountHelp] = useState(false);

    const validateEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

    const validatePassword = (pwd: string): { ok: boolean; firstError: string | null } => {
        if (pwd.length < 8) return { ok: false, firstError: 'At least 8 characters' };
        if (!/[A-Z]/.test(pwd)) return { ok: false, firstError: 'Add one uppercase letter' };
        if (!/[a-z]/.test(pwd)) return { ok: false, firstError: 'Add one lowercase letter' };
        if (!/\d/.test(pwd)) return { ok: false, firstError: 'Add one number' };
        return { ok: true, firstError: null };
    };

    const validateForm = (): boolean => {
        let valid = true;
        setEmailError(null);
        setPasswordError(null);
        setConfirmPasswordError(null);
        setNameError(null);
        setError(null);

        if (!name.trim()) {
            setNameError('Name is required');
            valid = false;
        } else if (name.trim().length < 2) {
            setNameError('At least 2 characters');
            valid = false;
        }

        if (!email.trim()) {
            setEmailError('Email is required');
            valid = false;
        } else if (!validateEmail(email.trim())) {
            setEmailError('Enter a valid email');
            valid = false;
        }

        const pv = validatePassword(password);
        if (!password.trim()) {
            setPasswordError('Password is required');
            valid = false;
        } else if (!pv.ok) {
            setPasswordError(pv.firstError);
            valid = false;
        }

        if (!confirmPassword.trim()) {
            setConfirmPasswordError('Confirm your password');
            valid = false;
        } else if (password !== confirmPassword) {
            setConfirmPasswordError('Passwords do not match');
            valid = false;
        }

        return valid;
    };

    const onSubmit = async () => {
        if (loading || !validateForm()) return;

        setLoading(true);
        setError(null);
        setExistingAccountHelp(false);
        try {
            await signup({
                email: email.trim().toLowerCase(),
                password,
                name: name.trim() || null,
            });
            router.replace('/(tabs)/two');
        } catch (e: unknown) {
            const mapped = mapSignupError(e);
            if (mapped === 'EXISTING_ACCOUNT') {
                setExistingAccountHelp(true);
                setError(null);
            } else {
                setError(mapped);
            }
        } finally {
            setLoading(false);
        }
    };

    const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

    const formReady =
        name.trim().length >= 2 &&
        email.trim() &&
        password.length >= 8 &&
        confirmPassword &&
        password === confirmPassword;

    return (
        <AuthScreenShell
            title="Create account"
            subtitle="One account for checkout, rewards, and saved favorites."
            onBack={goBack}
        >
            {error ? <AuthErrorBanner message={error} /> : null}

            {existingAccountHelp ? (
                <View style={styles.existingBox}>
                    <Text style={styles.existingTitle}>Account already exists</Text>
                    <Text style={styles.existingBody}>
                        This email is already registered. Sign in with your existing FaceShine account
                        or reset your password.
                    </Text>
                    <TouchableOpacity
                        style={styles.existingPrimary}
                        onPress={() => router.push('/login')}
                        activeOpacity={0.88}
                    >
                        <Text style={styles.existingPrimaryText}>Sign In</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.existingSecondary}
                        onPress={() =>
                            router.push(
                                (email.trim()
                                    ? `/forgot-password?email=${encodeURIComponent(email.trim().toLowerCase())}`
                                    : '/forgot-password') as Href
                            )
                        }
                        activeOpacity={0.88}
                    >
                        <Text style={styles.existingSecondaryText}>Reset Password</Text>
                    </TouchableOpacity>
                </View>
            ) : null}

            <AuthField
                label="Your name"
                icon="person-outline"
                value={name}
                onChangeText={(t) => {
                    setName(t);
                    if (nameError) setNameError(null);
                }}
                autoComplete="name"
                textContentType="name"
                placeholder="Jane Doe"
                error={nameError}
            />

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
                textContentType="newPassword"
                autoComplete="password-new"
                placeholder="Strong password"
                error={passwordError}
            />
            {!passwordError ? (
                <AuthHint>8+ characters with uppercase, lowercase, and a number.</AuthHint>
            ) : null}

            <AuthField
                label="Confirm password"
                icon="shield-checkmark-outline"
                value={confirmPassword}
                onChangeText={(t) => {
                    setConfirmPassword(t);
                    if (confirmPasswordError) setConfirmPasswordError(null);
                }}
                secureTextEntry
                textContentType="newPassword"
                placeholder="Same as above"
                error={confirmPasswordError}
            />

            <AuthPrimaryButton
                label="Create account"
                onPress={onSubmit}
                loading={loading}
                disabled={!formReady || loading}
            />

            <AuthFooterLink
                muted="Already a member?"
                action="Sign in"
                onPress={() => router.push('/login')}
            />
        </AuthScreenShell>
    );
}

const styles = StyleSheet.create({
    existingBox: {
        backgroundColor: 'rgba(17, 24, 39, 0.04)',
        borderRadius: 16,
        padding: 16,
        marginBottom: 20,
    },
    existingTitle: { fontSize: 16, fontWeight: '700', color: AUTH_TEXT, marginBottom: 8 },
    existingBody: { fontSize: 14, lineHeight: 20, color: AUTH_MUTED, marginBottom: 14 },
    existingPrimary: {
        backgroundColor: AUTH_TEXT,
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
        marginBottom: 10,
    },
    existingPrimaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
    existingSecondary: {
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: 'rgba(17, 24, 39, 0.15)',
    },
    existingSecondaryText: { color: AUTH_TEXT, fontSize: 16, fontWeight: '600' },
});
