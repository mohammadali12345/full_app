import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Image,
    Alert,
    RefreshControl,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useWishlist } from '@/context/WishlistContext';
import { useCart } from '@/context/CartContext';

interface WishlistItem {
    id: string;
    productGid: string;
    title: string;
    imageUrl?: string;
    price?: string;
    currencyCode?: string;
    availableForSale?: boolean;
    addedAt: string;
}

export default function WishlistScreen() {
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();
    const { wishlist, removeFromWishlist } = useWishlist();
    const { addToCart } = useCart();
    const [refreshing, setRefreshing] = useState(false);

    const onRefresh = () => {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 1000);
    };

    const handleRemoveFromWishlist = (productGid: string) => {
        removeFromWishlist(productGid);
        Alert.alert('Success', 'Item removed from wishlist');
    };

    const handleAddToCart = (item: any) => {
        const cartItem = {
            id: item.id,
            title: item.title,
            price: item.price,
            imageUrl: item.imageUrl,
            quantity: 1,
            variantId: item.id
        };
        addToCart(cartItem);
        Alert.alert('Success', 'Item added to cart');
    };

    const handleProductPress = (productGid: string) => {
        router.push({
            pathname: '/(tabs)/product-details',
            params: { productId: productGid },
        });
    };

    if (authLoading) {
        return (
            <View className="flex-1 justify-center items-center bg-white">
                <Text className="text-gray-500">Loading...</Text>
            </View>
        );
    }

    return (
        <View className="flex-1 bg-white">
            {/* Header */}
            <View className="flex-row items-center justify-between px-4 pt-12 pb-4">
                <Text className="text-xl font-bold text-black">My Wishlist</Text>
                <Text className="text-gray-500">{wishlist.length} items</Text>
            </View>

            <ScrollView
                className="flex-1 px-4 mb-24"
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
            >

                {wishlist.length === 0 ? (
                    <View className="flex-1 justify-center items-center py-20">
                        <FontAwesome name="heart-o" size={64} color="#D1D5DB" />
                        <Text className="text-xl font-semibold text-gray-500 mt-4 mb-2">
                            Your wishlist is empty
                        </Text>
                        <Text className="text-gray-400 text-center mb-6">
                            Start adding products you love to your wishlist
                        </Text>
                        <TouchableOpacity
                            onPress={() => router.push('/(tabs)/categories')}
                            className="bg-blue-500 px-6 py-3 rounded-full"
                        >
                            <Text className="text-white font-semibold">Browse Products</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    wishlist.map((item) => (
                        <View key={item.id} className="bg-white rounded-2xl p-4 mb-4 shadow-sm border border-gray-100">
                            {/* Remove button - positioned absolutely */}
                            <TouchableOpacity
                                onPress={() => handleRemoveFromWishlist(item.productGid)}
                                className="absolute top-3 right-3 w-8 h-8 bg-gray-100 rounded-full items-center justify-center z-10"
                            >
                                <FontAwesome name="times" size={14} color="#6B7280" />
                            </TouchableOpacity>

                            {/* Product Header with Image */}
                            <View className="flex-row items-start mb-3">
                                {/* Product Image */}
                                <Image
                                    source={{ uri: item.imageUrl || 'https://via.placeholder.com/150' }}
                                    className="w-20 h-20 rounded-xl mr-4"
                                    resizeMode="cover"
                                />

                                {/* Product Info */}
                                <View className="flex-1 pr-8">
                                    <Text className="text-lg font-semibold text-black mb-2" numberOfLines={2}>
                                        {item.title}
                                    </Text>

                                    {/* Price per item */}
                                    <Text className="text-base font-medium text-gray-600 mb-1">
                                        {item.price} each
                                    </Text>

                                    {/* Availability Status */}
                                    {item.availableForSale === false && (
                                        <View className="bg-red-100 px-2 py-1 rounded self-start mb-1">
                                            <Text className="text-red-600 text-xs font-medium">Out of Stock</Text>
                                        </View>
                                    )}

                                    {/* Added Date */}
                                    <Text className="text-gray-500 text-sm">
                                        Added {new Date(item.addedAt).toLocaleDateString()}
                                    </Text>
                                </View>
                            </View>

                            {/* Add to Cart Button */}
                            <TouchableOpacity
                                onPress={() => handleAddToCart(item)}
                                disabled={!item.availableForSale}
                                className={`mt-3 rounded-lg py-3 px-4 ${item.availableForSale ? 'bg-black' : 'bg-gray-300'
                                    }`}
                            >
                                <Text className="text-center text-white font-bold text-base">
                                    {item.availableForSale ? 'ADD TO CART' : 'OUT OF STOCK'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ))
                )}
            </ScrollView>
        </View>
    );
}
