// Offline banner component to show when user is offline
import { View, Text, Animated } from 'react-native';
import { useEffect, useRef } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

export default function OfflineBanner() {
    const { isConnected, isInternetReachable } = useNetworkStatus();
    const slideAnim = useRef(new Animated.Value(-100)).current;

    const isOffline = !isConnected || isInternetReachable === false;

    useEffect(() => {
        Animated.spring(slideAnim, {
            toValue: isOffline ? 0 : -100,
            useNativeDriver: true,
            tension: 50,
            friction: 8,
        }).start();
    }, [isOffline]);

    if (!isOffline) {
        return null;
    }

    return (
        <Animated.View
            style={{
                transform: [{ translateY: slideAnim }],
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                zIndex: 9999,
                backgroundColor: '#EF4444',
                paddingVertical: 12,
                paddingHorizontal: 16,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
                elevation: 5,
            }}
        >
            <FontAwesome name="wifi" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 14 }}>
                No internet connection. Some features may be unavailable.
            </Text>
        </Animated.View>
    );
}


