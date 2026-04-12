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
import { useRouter, usePathname } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useWishlist } from '@/context/WishlistContext';
import { useCart } from '@/context/CartContext';
import { EmptyWishlist } from '@/components/EmptyStates';
import { fetchProductById } from '../../api/shopify';
import { logger } from '@/utils/logger';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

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
    const pathname = usePathname();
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

    const formatPrice = (
        amount?: string | number,
        currencyCode: string = 'USD'
    ): string => {
        if (amount === undefined || amount === null) {
            return '$0.00';
        }
        const numeric =
            typeof amount === 'number' ? amount : parseFloat(String(amount));
        if (Number.isNaN(numeric)) {
            return typeof amount === 'string' ? amount : '$0.00';
        }
        return currencyCode === 'USD'
            ? `$${numeric.toFixed(2)}`
            : `${numeric.toFixed(2)} ${currencyCode}`;
    };

    const handleAddToCart = async (item: WishlistItem) => {
        try {
            const productResponse = await fetchProductById(item.productGid);
            const productData =
                productResponse?.data?.product ?? productResponse?.product ?? null;

            if (!productData) {
                Alert.alert('Error', 'Unable to load product details.');
                return;
            }

            const variants = productData.variants?.edges
                ? productData.variants.edges.map((edge: any) => edge?.node).filter(Boolean)
                : Array.isArray(productData.variants)
                    ? productData.variants
                    : [];

            const primaryVariant = variants[0];
            const variantId = primaryVariant?.id;

            if (!variantId) {
                Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                return;
            }

            const price =
                item.price ||
                formatPrice(
                    primaryVariant?.price?.amount ?? primaryVariant?.price,
                    primaryVariant?.price?.currencyCode ?? 'USD'
                );

            const cartItem = {
                id: productData.id ?? item.productGid,
                title: item.title,
                price,
                imageUrl: item.imageUrl,
                quantity: 1,
                variantId,
            };

            addToCart(cartItem);
            Alert.alert('Success', 'Item added to cart');
        } catch (error) {
            logger.error('Failed to add wishlist item to cart', error);
            Alert.alert('Error', 'Unable to add item to cart right now.');
        }
    };

    const handleProductPress = (productGid: string) => {
        router.push({
            pathname: '/(tabs)/product-details',
            params: { id: productGid, from: 'wishlist', returnTo: pathname },
        });
    };

    if (authLoading) {
        return (
            <View className="flex-1 justify-center items-center" style={{ backgroundColor: APP_SCREEN_BACKGROUND }}>
                <Text className="text-gray-500">Loading...</Text>
            </View>
        );
    }

    return (
        <View className="flex-1" style={{ backgroundColor: APP_SCREEN_BACKGROUND }}>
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
                    <EmptyWishlist onBrowse={() => router.push('/(tabs)/categories')} />
                ) : (
                    wishlist.map((item) => (
                        <View key={item.id} className="bg-white rounded-2xl p-4 mb-4 shadow-sm border border-gray-100">
                            {/* Remove button - positioned absolutely */}
                            <TouchableOpacity
                                onPress={() => handleRemoveFromWishlist(item.productGid)}
                                className="absolute top-3 right-3 w-8 h-8 bg-gray-100 rounded-full items-center justify-center z-10"
                                accessibilityLabel="Remove from wishlist"
                                accessibilityRole="button"
                            >
                                <FontAwesome name="times" size={14} color="#6B7280" />
                            </TouchableOpacity>

                            {/* Product Header with Image */}
                            <TouchableOpacity
                                onPress={() => handleProductPress(item.productGid)}
                                className="flex-row items-start mb-3"
                                accessibilityLabel={`View ${item.title}`}
                                accessibilityRole="button"
                            >
                                {/* Product Image */}
                                <Image
                                    source={{ uri: item.imageUrl || 'https://via.placeholder.com/150' }}
                                    style={{ width: 80, height: 80, borderRadius: 12, marginRight: 16 }}
                                    resizeMode="cover"
                                    accessibilityLabel={`${item.title} product image`}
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
                            </TouchableOpacity>

                            {/* Add to Cart Button */}
                            <TouchableOpacity
                                onPress={() => handleAddToCart(item)}
                                disabled={!item.availableForSale}
                                className={`mt-3 rounded-lg py-3 px-4 ${item.availableForSale ? 'bg-black' : 'bg-gray-300'
                                    }`}
                                accessibilityLabel={item.availableForSale ? 'Add to cart' : 'Out of stock'}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: !item.availableForSale }}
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
