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
            router.push(fallbackRoute);
        }
        // If no fallback and can't go back, do nothing (stay on current page)
    };

    return (
        <View className="flex-row items-center mb-4">
            <TouchableOpacity
                onPress={handleBack}
                className="bg-gray-100 p-2 rounded-full mr-3"
            >
                <Ionicons name="chevron-back" size={22} color="#333" />
            </TouchableOpacity>
            {title && <Text className="text-lg font-semibold text-gray-800">{title}</Text>}
        </View>
    );
}
