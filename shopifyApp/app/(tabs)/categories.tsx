import { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';

// Collection interface
interface Collection {
    id: string;
    title: string;
    handle: string;
    description: string;
    image: string | null;
}

export default function CategoriesScreen() {
    const [categories, setCategories] = useState<Collection[]>([]);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const loadCategories = async () => {
            try {
                setLoading(true);
                const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000'}/shopify/categories`);
                if (response.ok) {
                    const data = await response.json();
                    setCategories(data);
                } else {
                    console.error('Categories API response not ok:', response.status);
                }
            } catch (error) {
                console.error('Error fetching categories:', error);
            } finally {
                setLoading(false);
            }
        };
        loadCategories();
    }, []);

    return (
        <ScrollView className="flex-1 bg-white px-4 pt-6">
            {/* App Title */}
            <Text className="text-3xl font-bold text-center mb-4 tracking-wide">basket.</Text>

            {/* Search Bar */}
            <TouchableOpacity
                onPress={() => router.push('/search')}
                className="flex-row items-center bg-gray-100 rounded-full px-4 py-3 mb-6"
                style={{ height: 50 }}
            >
                <FontAwesome name="search" size={18} color="#555" style={{ marginRight: 8 }} />
                <Text className="text-sm text-gray-600">Search for your favorite products</Text>
            </TouchableOpacity>

            {/* Filter Tabs */}
            <View className="flex-row justify-around mb-6">
                {['Face', 'Eyes', 'Lips'].map((tab) => (
                    <TouchableOpacity key={tab}>
                        <Text className="font-bold text-gray-700">{tab}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Categories List */}
            <View className="pb-8">
                {loading ? (
                    <View className="flex-1 justify-center items-center py-8">
                        <Text className="text-gray-500">Loading categories...</Text>
                    </View>
                ) : categories.length > 0 ? (
                    categories.map((item) => (
                        <TouchableOpacity
                            key={item.id}
                            className="bg-gray-100 rounded-xl px-4 py-4 mb-4 flex-row justify-between items-center"
                            onPress={() =>
                                router.push(`/collection/${item.handle}`)
                            }
                        >
                            <View className="flex-1">
                                <Text className="font-semibold text-gray-800 text-lg">{item.title}</Text>
                                {item.description && (
                                    <Text className="text-gray-600 text-sm mt-1" numberOfLines={2}>
                                        {item.description}
                                    </Text>
                                )}
                            </View>
                            <Text className="text-xl text-gray-400 ml-4">›</Text>
                        </TouchableOpacity>
                    ))
                ) : (
                    <View className="flex-1 justify-center items-center py-8">
                        <Text className="text-gray-500">No categories found</Text>
                    </View>
                )}
            </View>
        </ScrollView>
    );
}
