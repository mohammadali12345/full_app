    import { View, Text, TouchableOpacity } from 'react-native';
    import { useRouter } from 'expo-router';
    import { Ionicons } from '@expo/vector-icons';

    type BackButtonProps = {
    title?: string;
    };

    export default function BackButton({ title }: BackButtonProps) {
    const router = useRouter();

    return (
        <View className="flex-row items-center mb-4">
        <TouchableOpacity
            onPress={() => router.back()}
            className="bg-gray-100 p-2 rounded-full mr-3"
        >
            <Ionicons name="chevron-back" size={22} color="#333" />
        </TouchableOpacity>
        {title && <Text className="text-lg font-semibold text-gray-800">{title}</Text>}
        </View>
    );
    }
