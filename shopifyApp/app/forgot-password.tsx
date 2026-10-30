import React, { useState, useMemo } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { requestPasswordReset } from '@/api/auth';
import type { ApiRequestError } from '@/api/http';
import {
    AuthScreenShell,
    AuthField,
    AuthPrimaryButton,
    AuthErrorBanner,
    AuthHint,
    AUTH_TEXT,
} from '@/components/auth/AuthLayout';

function isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function ForgotPasswordScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ email?: string }>();
    const prefill = typeof params.email === 'string' ? params.email : '';

    const [email, setEmail] = useState(prefill);
    const [emailError, setEmailError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const goBackToLogin = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/login');
    };

    const normalizeError = (e: unknown): string => {
        const status = (e as ApiRequestError)?.status;
        const msg = (e instanceof Error ? e.message : '').trim();
        if (status === 429) {
            return msg || 'Too many attempts. Please wait and try again.';
        }
        if (status === 503) {
            return msg || 'Unable to process your request right now. Please try again later.';
        }
        if (msg.toLowerCase().includes('network') || msg.toLowerCase().includes('connection')) {
            return 'Check your connection and try again.';
        }
        return msg || 'Something went wrong. Try again.';
    };

    const onSubmit = async () => {
        if (loading || submitted) return;

        setEmailError(null);
        setError(null);

        if (!email.trim()) {
            setEmailError('Email is required');
            return;
        }
        if (!isValidEmail(email)) {
            setEmailError('Enter a valid email');
            return;
        }

        setLoading(true);
        try {
            await requestPasswordReset(email.trim().toLowerCase());
            setSubmitted(true);
        } catch (e: unknown) {
            setError(normalizeError(e));
        } finally {
            setLoading(false);
        }
    };

    const submitDisabled = useMemo(
        () => loading || submitted || !email.trim() || !isValidEmail(email),
        [email, loading, submitted]
    );

    if (submitted) {
        return (
            <AuthScreenShell
                title="Check your email"
                subtitle="Password reset requested"
                onBack={goBackToLogin}
            >
                <AuthHint>
                    If an account exists for this email, you&apos;ll receive a password reset link.
                    After resetting your password on the FaceShine website, return here and sign in.
                </AuthHint>
                <AuthPrimaryButton label="Back to Sign In" onPress={goBackToLogin} />
            </AuthScreenShell>
        );
    }

    return (
        <AuthScreenShell
            title="Reset password"
            subtitle="We'll email you a secure link to reset your password on faceshine.me."
            onBack={goBackToLogin}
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

            <AuthPrimaryButton
                label="Send reset link"
                onPress={onSubmit}
                loading={loading}
                disabled={submitDisabled}
            />

            <TouchableOpacity onPress={goBackToLogin} style={styles.backLink} activeOpacity={0.7}>
                <Text style={styles.backLinkText}>Back to Sign In</Text>
            </TouchableOpacity>
        </AuthScreenShell>
    );
}

const styles = StyleSheet.create({
    backLink: { marginTop: 20, alignItems: 'center' },
    backLinkText: { fontSize: 15, fontWeight: '600', color: AUTH_TEXT },
});
