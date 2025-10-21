    import { View, Text, Pressable } from 'react-native';
    import { FontAwesome } from '@expo/vector-icons';

    export default function Header() {
    return (
        <View className="flex-row items-center justify-between pb-4">
        {/* Centered Logo */}
        <View className="flex-1 items-center">
            <Text className="text-xl font-bold">Glamourique</Text>
        </View>

        {/* Sales Icon */}
        <Pressable className="absolute right-0">
            <FontAwesome name="percent" size={20} />
        </Pressable>
        </View>
    );
    }
console.log("🧩 Rendering: Header");