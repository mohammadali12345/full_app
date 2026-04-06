import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { signup } from '@/api/auth';
import { enablePushRegistration } from '@/hooks/usePushNotifications';
import { logger } from '@/utils/logger';
import {
    AuthScreenShell,
    AuthField,
    AuthPrimaryButton,
    AuthFooterLink,
    AuthErrorBanner,
    AuthHint,
} from '@/components/auth/AuthLayout';

export default function SignupScreen() {
    const router = useRouter();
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
        } else if (!validateEmail(email)) {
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
        if (!validateForm()) return;

        setLoading(true);
        try {
            await signup({ email: email.trim(), password, name: name.trim() || null });
            try {
                await enablePushRegistration();
                logger.log('[Signup] Push registered');
            } catch (err) {
                logger.error('[Signup] Push failed:', err);
            }
            router.replace('/(tabs)');
        } catch (e: any) {
            const msg = (e?.message || '').toLowerCase();
            if (msg.includes('409') || msg.includes('already') || msg.includes('duplicate')) {
                setError('That email is already registered. Sign in instead.');
            } else if (msg.includes('network') || msg.includes('fetch')) {
                setError('Check your connection and try again.');
            } else if (msg.includes('400')) {
                setError('Please check your details and try again.');
            } else if (msg.includes('500')) {
                setError('Server busy. Try again shortly.');
            } else {
                setError(e?.message || 'Signup failed.');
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
                disabled={!formReady}
            />

            <AuthFooterLink
                muted="Already a member?"
                action="Sign in"
                onPress={() => router.push('/login')}
            />
        </AuthScreenShell>
    );
}
