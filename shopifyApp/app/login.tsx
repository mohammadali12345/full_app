import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { Link } from 'expo-router';

export default function LoginScreen() {
    const { login, loading } = useAuth();
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);

    const normalizeError = (e: any): string => {
        const msg = (e?.message || '').toLowerCase();
        if (!msg) return 'Login failed';
        if (msg.includes('network request failed') || msg.includes('failed to fetch') || msg.includes('network')) {
            return 'Network error — check your internet or server URL.';
        }
        if (msg.includes('401') || msg.includes('invalid')) {
            return 'Invalid email or password.';
        }
        return e?.message || 'Login failed';
    };

    const onSubmit = async () => {
        if (!email || !password) {
            setError('Email and password are required.');
            return;
        }
        setError(null);
        try {
            await login(email, password);
            router.replace('/');
        } catch (e: any) {
            setError(normalizeError(e));
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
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
                            onChangeText={setEmail}
                            autoCapitalize="none"
                            keyboardType="email-address"
                            placeholder="you@example.com"
                            placeholderTextColor="#9CA3AF"
                            style={{ borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 }}
                        />
                    </View>

                    <View style={{ gap: 6 }}>
                        <Text style={{ fontSize: 14, color: '#374151' }}>Password</Text>
                        <TextInput
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry
                            placeholder="••••••••"
                            placeholderTextColor="#9CA3AF"
                            style={{ borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 }}
                        />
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
                backgroundColor: '#fff',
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


