import { View, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

type BackButtonProps = {
    title?: string;
    fallbackRoute?: string; // Optional fallback if can't go back
};

export default function BackButton({ title, fallbackRoute }: BackButtonProps) {
    const router = useRouter();

    const handleBack = () => {
        if (router.canGoBack()) {
            router.back();
        } else if (fallbackRoute) {
            router.push(fallbackRoute as any);
        }
    };

    return (
        <View className="flex-row items-center mb-4" style={{ minWidth: 0 }}>
            <TouchableOpacity
                onPress={handleBack}
                className="bg-gray-100 rounded-full mr-3 items-center justify-center"
                style={{ minWidth: 44, minHeight: 44 }}
                hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
                activeOpacity={0.65}
                accessibilityRole="button"
                accessibilityLabel="Go back"
            >
                <Ionicons name="chevron-back" size={26} color="#333" />
            </TouchableOpacity>
            {title ? (
                <Text
                    className="text-lg font-semibold text-gray-800 flex-1"
                    style={{ minWidth: 0 }}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                >
                    {title}
                </Text>
            ) : null}
        </View>
    );
}
