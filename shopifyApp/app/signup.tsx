import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { signup } from '@/api/auth';
import { enablePushRegistration } from '@/hooks/usePushNotifications';
import { logger } from '@/utils/logger';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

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

    const validateEmail = (email: string): boolean => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    };

    const validatePassword = (password: string): { isValid: boolean; errors: string[] } => {
        const errors: string[] = [];

        if (password.length < 8) {
            errors.push('Password must be at least 8 characters');
        }
        if (!/[A-Z]/.test(password)) {
            errors.push('Password must contain at least one uppercase letter');
        }
        if (!/[a-z]/.test(password)) {
            errors.push('Password must contain at least one lowercase letter');
        }
        if (!/\d/.test(password)) {
            errors.push('Password must contain at least one number');
        }

        return { isValid: errors.length === 0, errors };
    };

    const validateForm = (): boolean => {
        let isValid = true;

        // Clear previous errors
        setEmailError(null);
        setPasswordError(null);
        setConfirmPasswordError(null);
        setNameError(null);
        setError(null);

        // Validate name
        if (!name.trim()) {
            setNameError('Name is required');
            isValid = false;
        } else if (name.trim().length < 2) {
            setNameError('Name must be at least 2 characters');
            isValid = false;
        }

        // Validate email
        if (!email.trim()) {
            setTimeout(() => setEmailError('Email is required'), 100);
            isValid = false;
        } else if (!validateEmail(email)) {
            setTimeout(() => setEmailError('Please enter a valid email address'), 100);
            isValid = false;
        }

        // Validate password
        const passwordValidation = validatePassword(password);
        if (!password.trim()) {
            setPasswordError('Password is required');
            isValid = false;
        } else if (!passwordValidation.isValid) {
            setPasswordError(passwordValidation.errors[0]);
            isValid = false;
        }

        // Validate confirm password
        if (!confirmPassword.trim()) {
            setConfirmPasswordError('Please confirm your password');
            isValid = false;
        } else if (password !== confirmPassword) {
            setConfirmPasswordError('Passwords do not match');
            isValid = false;
        }

        return isValid;
    };

    const onSubmit = async () => {
        if (!validateForm()) {
            return;
        }

        setLoading(true);
        try {
            await signup({ email: email.trim(), password, name: name.trim() || null });

            // Register for push notifications after signup (links device to new user account)
            try {
                await enablePushRegistration();
                logger.log('[Signup] Push notifications registered after signup');
            } catch (error) {
                // Silently fail - push registration is optional
                logger.error('[Signup] Push notification registration failed:', error);
            }

            router.replace('/');
        } catch (e: any) {
            const msg = (e?.message || '').toLowerCase();
            if (msg.includes('409') || msg.includes('already exists') || msg.includes('duplicate')) {
                setError('This email is already registered. Please try logging in instead.');
            } else if (msg.includes('network') || msg.includes('failed to fetch')) {
                setError('Network error — check your internet connection.');
            } else if (msg.includes('400') || msg.includes('bad request')) {
                setError('Invalid information provided. Please check your details.');
            } else if (msg.includes('500') || msg.includes('server error')) {
                setError('Server error. Please try again later.');
            } else {
                setError(e?.message || 'Signup failed. Please try again.');
            }
        } finally {
            setLoading(false);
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
                    <Text style={{ fontSize: 28, fontWeight: '700', marginBottom: 8, color: '#111' }}>Create account</Text>
                    <Text style={{ fontSize: 14, color: '#6B7280' }}>Join basket. to shop and earn rewards</Text>
                </View>

                {/* Form Section */}
                <View style={{ gap: 12 }}>
                    <View style={{ gap: 6 }}>
                        <Text style={{ fontSize: 14, color: '#374151' }}>Full Name</Text>
                        <TextInput
                            value={name}
                            onChangeText={(text) => {
                                setName(text);
                                if (nameError) setNameError(null);
                            }}
                            placeholder="Enter your full name"
                            placeholderTextColor="#9CA3AF"
                            style={{
                                borderWidth: 1,
                                borderColor: nameError ? '#DC2626' : '#E5E7EB',
                                borderRadius: 10,
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                fontSize: 16
                            }}
                        />
                        {nameError && (
                            <Text style={{ color: '#DC2626', fontSize: 12, marginTop: 2 }}>{nameError}</Text>
                        )}
                    </View>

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
                            placeholder="Create a strong password"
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
                        <Text style={{ color: '#6B7280', fontSize: 12, marginTop: 2 }}>
                            Password must be at least 8 characters with uppercase, lowercase, and numbers
                        </Text>
                    </View>

                    <View style={{ gap: 6 }}>
                        <Text style={{ fontSize: 14, color: '#374151' }}>Confirm Password</Text>
                        <TextInput
                            value={confirmPassword}
                            onChangeText={(text) => {
                                setConfirmPassword(text);
                                if (confirmPasswordError) setConfirmPasswordError(null);
                            }}
                            secureTextEntry
                            placeholder="Confirm your password"
                            placeholderTextColor="#9CA3AF"
                            style={{
                                borderWidth: 1,
                                borderColor: confirmPasswordError ? '#DC2626' : '#E5E7EB',
                                borderRadius: 10,
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                fontSize: 16
                            }}
                        />
                        {confirmPasswordError && (
                            <Text style={{ color: '#DC2626', fontSize: 12, marginTop: 2 }}>{confirmPasswordError}</Text>
                        )}
                    </View>

                    {error ? (
                        <Text style={{ color: '#DC2626', marginTop: 4, fontSize: 14 }}>{error}</Text>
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
                        disabled={loading || !email || !password || !confirmPassword || !name}
                        style={{
                            backgroundColor: '#16A34A',
                            opacity: loading || !email || !password || !confirmPassword || !name ? 0.7 : 1,
                            borderRadius: 12,
                            paddingVertical: 18,
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 56,
                            width: '100%',
                        }}
                    >
                        {loading ? (
                            <ActivityIndicator color="#fff" size="small" />
                        ) : (
                            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Create account</Text>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => router.push('/login')}
                        style={{
                            backgroundColor: '#111827',
                            borderRadius: 12,
                            paddingVertical: 18,
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 56,
                            width: '100%',
                        }}
                    >
                        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Back to login</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}


