import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { Link } from 'expo-router';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

export default function LoginScreen() {
    const { login, loading } = useAuth();
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [emailError, setEmailError] = useState<string | null>(null);
    const [passwordError, setPasswordError] = useState<string | null>(null);

    const validateEmail = (email: string): boolean => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    };

    const validateForm = (): boolean => {
        let isValid = true;

        // Clear previous errors
        setEmailError(null);
        setPasswordError(null);
        setError(null);

        // Validate email
        if (!email.trim()) {
            setEmailError('Email is required');
            isValid = false;
        } else if (!validateEmail(email)) {
            setEmailError('Please enter a valid email address');
            isValid = false;
        }

        // Validate password
        if (!password.trim()) {
            setPasswordError('Password is required');
            isValid = false;
        } else if (password.length < 6) {
            setPasswordError('Password must be at least 6 characters');
            isValid = false;
        }

        return isValid;
    };

    const normalizeError = (e: any): string => {
        const msg = (e?.message || '').toLowerCase();

        // Check for 401 status first (wrong credentials)
        if (e?.status === 401 || msg.includes('invalid credentials') || msg.includes('unauthorized')) {
            return 'Wrong email or password. Please try again.';
        }

        if (!msg) return 'Login failed. Please try again.';
        if (msg.includes('network request failed') || msg.includes('failed to fetch') || msg.includes('network')) {
            return 'Network error — check your internet connection.';
        }
        if (msg.includes('403') || msg.includes('forbidden')) {
            return 'Access denied. Please contact support if this continues.';
        }
        if (msg.includes('404') || msg.includes('not found')) {
            return 'Account not found. Please check your email or create a new account.';
        }
        if (msg.includes('500') || msg.includes('server error')) {
            return 'Server error. Please try again later.';
        }
        return e?.message || 'Login failed. Please try again.';
    };

    const onSubmit = async () => {
        if (!validateForm()) {
            return;
        }

        try {
            await login(email.trim(), password);
            router.replace('/');
        } catch (e: any) {
            setError(normalizeError(e));
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: APP_SCREEN_BACKGROUND }}>
            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 24, paddingBottom: 200 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                {/* Header Section */}
                <View style={{ marginTop: 60, marginBottom: 40 }}>
                    <Text style={{ fontSize: 28, fontWeight: '700', marginBottom: 8, color: '#111' }}>Welcome back</Text>
                    <Text style={{ fontSize: 14, color: '#6B7280' }}>Sign in to continue</Text>
                </View>

                {/* Form Section */}
                <View style={{ gap: 12 }}>
                    <View style={{ gap: 6 }}>
                        <Text style={{ fontSize: 14, color: '#374151' }}>Email</Text>
                        <TextInput
                            value={email}
                            onChangeText={(text) => {
                                setEmail(text);
                                if (emailError) setEmailError(null);
                            }}
                            autoCapitalize="none"
                            keyboardType="email-address"
                            placeholder="you@example.com"
                            placeholderTextColor="#9CA3AF"
                            style={{
                                borderWidth: 1,
                                borderColor: emailError ? '#DC2626' : '#E5E7EB',
                                borderRadius: 10,
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                fontSize: 16
                            }}
                        />
                        {emailError && (
                            <Text style={{ color: '#DC2626', fontSize: 12, marginTop: 2 }}>{emailError}</Text>
                        )}
                    </View>

                    <View style={{ gap: 6 }}>
                        <Text style={{ fontSize: 14, color: '#374151' }}>Password</Text>
                        <TextInput
                            value={password}
                            onChangeText={(text) => {
                                setPassword(text);
                                if (passwordError) setPasswordError(null);
                            }}
                            secureTextEntry
                            placeholder="••••••••"
                            placeholderTextColor="#9CA3AF"
                            style={{
                                borderWidth: 1,
                                borderColor: passwordError ? '#DC2626' : '#E5E7EB',
                                borderRadius: 10,
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                fontSize: 16
                            }}
                        />
                        {passwordError && (
                            <Text style={{ color: '#DC2626', fontSize: 12, marginTop: 2 }}>{passwordError}</Text>
                        )}
                    </View>

                    {error ? (
                        <Text style={{ color: '#DC2626', marginTop: 4 }}>{error}</Text>
                    ) : null}
                </View>
            </ScrollView>

            {/* Fixed Button Section - Always visible at bottom */}
            <View style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                backgroundColor: APP_SCREEN_BACKGROUND,
                padding: 24,
                borderTopWidth: 1,
                borderTopColor: '#E5E7EB',
                zIndex: 1000,
                elevation: 1000
            }}>
                <View style={{ gap: 12 }}>
                    <TouchableOpacity
                        onPress={onSubmit}
                        disabled={loading || !email || !password}
                        style={{
                            backgroundColor: '#111827',
                            opacity: loading || !email || !password ? 0.7 : 1,
                            borderRadius: 12,
                            paddingVertical: 18,
                            alignItems: 'center',
                            minHeight: 56,
                            justifyContent: 'center',
                            width: '100%',
                        }}
                    >
                        {loading ? (
                            <ActivityIndicator color="#fff" size="small" />
                        ) : (
                            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Sign in</Text>
                        )}
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => router.push('/signup')}
                        style={{
                            backgroundColor: '#16A34A',
                            borderRadius: 12,
                            paddingVertical: 18,
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 56,
                            width: '100%',
                        }}
                    >
                        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Create account</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}


