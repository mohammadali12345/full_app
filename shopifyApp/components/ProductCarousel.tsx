import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useEffect, useState } from 'react';
import ProductCard from './ProductCard';
import { fetchProductsByHandle } from '../api/shopify';
import { useRouter, usePathname } from 'expo-router';

type ProductCarouselProps = {
    title: string;
    sectionHandle: string;
    onAdd?: () => void;
};

type Product = {
    id: string;
    title: string;
    price: string;
    imageUrl: string;
    variantId: string; // ✅ Needed for checkout
};

export default function ProductCarousel({ title, sectionHandle, onAdd }: ProductCarouselProps) {
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        fetchProductsByHandle(sectionHandle).then((data) => {
            setProducts(data);
            setLoading(false);
        });
    }, [sectionHandle]);

    return (
        <View className="mb-4">
            <View className="flex-row justify-between items-center mb-2 px-4">
                <Text className="text-lg font-semibold text-black">{title}</Text>
                <TouchableOpacity
                    onPress={() =>
                        router.push({
                            pathname: '/(tabs)/product-list',
                            params: { section: sectionHandle, title, returnTo: pathname },
                        })
                    }
                >
                    <Text className="text-sm text-gray-700">View all</Text>
                </TouchableOpacity>
            </View>

            {loading ? (
                <ActivityIndicator size="large" color="#000" />
            ) : (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: 16 }}
                >
                    {products.map((product) => (
                        <View key={product.id} style={{ marginRight: 12 }}>
                            <ProductCard
                                id={product.id}
                                title={product.title}
                                price={product.price}
                                imageUrl={product.imageUrl}
                                variantId={product.variantId}
                                onAdd={onAdd}
                                from="home"
                            />
                        </View>
                    ))}
                </ScrollView>
            )}
        </View>
    );
}
