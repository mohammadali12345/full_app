    import { useEffect, useRef } from 'react';
    import { Animated, Text, View } from 'react-native';
    import { FontAwesome } from '@expo/vector-icons';

    export default function ToastMessage({ visible, message }: { visible: boolean; message: string }) {
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
        }).start();

        setTimeout(() => {
            Animated.timing(fadeAnim, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
            }).start();
        }, 2500);
        }
    }, [visible]);

    return (
        <Animated.View
        style={{
            opacity: fadeAnim,
            position: 'absolute',
            top: 50,
            left: 20,
            right: 20,
            zIndex: 10,
            padding: 12,
            backgroundColor: '#EEF2FF', // indigo tint
            borderColor: '#6366F1',     // indigo border
            borderWidth: 1,
            borderRadius: 12,
            flexDirection: 'row',
            alignItems: 'center',
            shadowColor: '#000',
            shadowOpacity: 0.1,
            shadowOffset: { width: 0, height: 2 },
            shadowRadius: 6,
        }}
        >
        <FontAwesome name="check-circle" size={20} color="#4F46E5" style={{ marginRight: 8 }} />
        <Text style={{ color: '#3730A3', fontWeight: '600' }}>{message}</Text>
        </Animated.View>
    );
    }
