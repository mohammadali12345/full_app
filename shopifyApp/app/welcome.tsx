import { useEffect, useRef } from 'react';
import { View, Text, Image, Animated, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

export default function WelcomeScreen() {
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.8)).current;
    const router = useRouter();
    const { user, loading } = useAuth();

    useEffect(() => {
        // Fade + Scale animation
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 1000,
                useNativeDriver: true,
            }),
            Animated.spring(scaleAnim, {
                toValue: 1,
                friction: 4,
                tension: 40,
                useNativeDriver: true,
            }),
        ]).start();

        if (loading) return;

        const timer = setTimeout(() => {
            router.replace('/(tabs)');
        }, 3000);

        return () => clearTimeout(timer);
    }, [loading, user, fadeAnim, scaleAnim, router]);

    return (
        <Animated.View
            style={{
                flex: 1,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: APP_SCREEN_BACKGROUND,
                opacity: fadeAnim,
                transform: [{ scale: scaleAnim }],
            }}
        >
            <Image
                source={{ uri: 'https://images01.nicepagecdn.com/page/45/94/website-template-preview-45949.jpg' }}
                style={{
                    width: 220,
                    height: 220,
                    borderRadius: 16, // 👈 Rounded corners
                    borderWidth: 2,
                    borderColor: '#ccc',
                    marginBottom: 24,
                }}
                resizeMode="contain"
            />
            <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#111', marginBottom: 8 }}>
                basket.
            </Text>
            <Text style={{ fontSize: 16, color: '#666', marginBottom: 28 }}>Your beauty shopping companion</Text>

            <View style={{ width: '85%', gap: 12 }}>
                <Pressable onPress={() => router.push('/login')} style={({ pressed }) => ({
                    backgroundColor: '#111827',
                    opacity: pressed ? 0.85 : 1,
                    borderRadius: 14,
                    paddingVertical: 18,
                    alignItems: 'center',
                })}>
                    <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Log in</Text>
                </Pressable>

                <Pressable onPress={() => router.push('/signup')} style={({ pressed }) => ({
                    backgroundColor: '#16A34A',
                    opacity: pressed ? 0.9 : 1,
                    borderRadius: 14,
                    paddingVertical: 18,
                    alignItems: 'center',
                })}>
                    <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Create account</Text>
                </Pressable>
            </View>
        </Animated.View>
    );
}
