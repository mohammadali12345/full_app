import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Image,
    FlatList,
    Alert,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { getRecentlyViewed, clearRecentlyViewed } from '@/hooks/useRecentlyViewed';

// Product interface
interface Product {
    id: string;
    title: string;
    price: string;
    image: string;
    description?: string;
    availableForSale?: boolean;
}

// Collection interface
interface Collection {
    id: string;
    title: string;
    handle: string;
    description?: string;
    image?: string;
}

export default function SearchScreen() {
    const router = useRouter();
    const { addToCart } = useCart();
    const { addToWishlist, isInWishlist } = useWishlist();
    const [searchQuery, setSearchQuery] = useState('');
    const [recentSearches, setRecentSearches] = useState([
        'Lipstick', 'Foundation', 'Perfume', 'Skincare'
    ]);
    const [searchResults, setSearchResults] = useState<Product[]>([]);
    const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
    const [categories, setCategories] = useState<Collection[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [loading, setLoading] = useState(false);

    // Load initial data
    useEffect(() => {
        loadCategories();
        loadRecentlyViewed();
    }, []);

    // Refresh recently viewed when component comes into focus
    useEffect(() => {
        const unsubscribe = router.addListener?.('focus', () => {
            loadRecentlyViewed();
        });

        return unsubscribe;
    }, [router]);


    const loadCategories = async () => {
        try {
            const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'}/shopify/categories`);
            if (response.ok) {
                const data = await response.json();
                setCategories(data.slice(0, 4)); // Limit to 4 categories for display
            }
        } catch (error) {
            console.error('Error loading categories:', error);
        }
    };

    const loadRecentlyViewed = async () => {
        try {
            // Load real recently viewed data from AsyncStorage
            const recentlyViewedData = await getRecentlyViewed();
            console.log('Recently viewed raw data:', recentlyViewedData);

            // Transform the data to match the Product interface
            const products = recentlyViewedData.map((item: any) => {
                // Handle different image formats from the API
                let imageUrl = 'https://via.placeholder.com/300';

                if (item.images?.edges?.[0]?.node?.url) {
                    imageUrl = item.images.edges[0].node.url;
                } else if (item.imageUrl) {
                    imageUrl = item.imageUrl;
                } else if (item.image) {
                    imageUrl = item.image;
                } else if (item.featuredImage?.url) {
                    imageUrl = item.featuredImage.url;
                }

                return {
                    id: item.id,
                    title: item.title,
                    price: item.price || item.variants?.edges?.[0]?.node?.price?.amount || '0.00',
                    image: imageUrl,
                    availableForSale: true
                };
            });

            console.log('Transformed recently viewed products:', products);
            setRecentlyViewed(products);
        } catch (error) {
            console.error('Error loading recently viewed:', error);
            // Fallback to empty array if there's an error
            setRecentlyViewed([]);
        }
    };

    const handleSearch = async (query: string) => {
        setSearchQuery(query);
        if (query.length > 0) {
            setIsSearching(true);
            setLoading(true);
            try {
                const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'}/shopify/search?q=${encodeURIComponent(query)}`);
                if (response.ok) {
                    const results = await response.json();
                    setSearchResults(results);
                } else {
                    setSearchResults([]);
                }
            } catch (error) {
                console.error('Error searching products:', error);
                setSearchResults([]);
            } finally {
                setLoading(false);
            }
        } else {
            setIsSearching(false);
            setSearchResults([]);
        }
    };

    const handleAddToCart = (product: Product) => {
        try {
            if (!product.availableForSale) {
                Alert.alert('Out of Stock', 'This product is currently out of stock.');
                return;
            }

            addToCart({
                id: product.id,
                title: product.title,
                price: product.price,
                imageUrl: product.image,
                quantity: 1,
                variantId: product.id
            });
            Alert.alert('Success', 'Item added to cart');
        } catch (error) {
            console.error('Error adding to cart:', error);
            Alert.alert('Error', 'Failed to add item to cart');
        }
    };

    const handleWishlist = async (product: Product) => {
        try {
            if (isInWishlist(product.id)) {
                Alert.alert('Already in Wishlist', 'This product is already in your wishlist!');
                return;
            }

            await addToWishlist({
                productGid: product.id,
                title: product.title,
                price: product.price,
                imageUrl: product.image,
                availableForSale: product.availableForSale
            });
            Alert.alert('Success', 'Item added to wishlist');
        } catch (error: any) {
            console.error('Error adding to wishlist:', error);
            if (error?.message === 'auth_required') {
                Alert.alert('Login Required', 'Please sign in to use wishlist');
                router.push('/login');
                return;
            }
            Alert.alert('Error', 'Failed to add item to wishlist');
        }
    };

    const handleClearRecentlyViewed = async () => {
        try {
            // Clear recently viewed from AsyncStorage using the proper hook
            await clearRecentlyViewed();
            setRecentlyViewed([]);
            Alert.alert('Success', 'Recently viewed cleared');
        } catch (error) {
            console.error('Error clearing recently viewed:', error);
            Alert.alert('Error', 'Failed to clear recently viewed');
        }
    };


    return (
        <View className="flex-1 bg-white">
            {/* Header */}
            <View className="flex-row items-center px-4 pt-12 pb-4">
                <TouchableOpacity onPress={() => router.back()} className="mr-4">
                    <FontAwesome name="arrow-left" size={20} color="#000" />
                </TouchableOpacity>
                <View className="flex-1">
                    <TextInput
                        className="bg-gray-50 rounded-full px-4 py-3 text-base"
                        placeholder="Search..."
                        value={searchQuery}
                        onChangeText={handleSearch}
                        autoFocus
                        style={{ height: 50 }}
                    />
                </View>
            </View>

            <View className="flex-1 px-4">
                {!isSearching ? (
                    <ScrollView showsVerticalScrollIndicator={false}>
                        {/* Recently Viewed */}
                        <View className="mb-6">
                            <View className="flex-row items-center justify-between mb-4">
                                <Text className="text-lg font-bold text-black">Recently viewed:</Text>
                                <TouchableOpacity onPress={handleClearRecentlyViewed}>
                                    <FontAwesome name="times-circle" size={20} color="#9CA3AF" />
                                </TouchableOpacity>
                            </View>

                            <FlatList
                                data={recentlyViewed}
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                keyExtractor={(item) => item.id}
                                renderItem={({ item: product }) => (
                                    <TouchableOpacity
                                        className="mr-4 w-48"
                                        onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: product.id } })}
                                    >
                                        <View className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                                            <View className="relative mb-3">
                                                <Image
                                                    source={{ uri: product.image }}
                                                    className="w-full h-32 rounded-xl"
                                                    resizeMode="cover"
                                                    onError={(error) => {
                                                        console.log('Image load error for product:', product.id, 'image URL:', product.image, 'error:', error);
                                                    }}
                                                    onLoad={() => {
                                                        console.log('Image loaded successfully for product:', product.id, 'image URL:', product.image);
                                                    }}
                                                />
                                                <TouchableOpacity
                                                    onPress={(e) => {
                                                        e.stopPropagation();
                                                        handleWishlist(product);
                                                    }}
                                                    className="absolute top-2 left-2 w-8 h-8 bg-white rounded-full items-center justify-center shadow-sm"
                                                >
                                                    <FontAwesome
                                                        name={isInWishlist(product.id) ? "heart" : "heart-o"}
                                                        size={16}
                                                        color="#EF4444"
                                                    />
                                                </TouchableOpacity>
                                                <View className="absolute top-2 right-2">
                                                    {!product.availableForSale ? (
                                                        <View className="bg-gray-500 rounded-full px-3 py-1">
                                                            <Text className="text-white text-xs font-medium">Out of Stock</Text>
                                                        </View>
                                                    ) : (
                                                        <TouchableOpacity
                                                            onPress={(e) => {
                                                                e.stopPropagation();
                                                                handleAddToCart(product);
                                                            }}
                                                            className="w-8 h-8 bg-white rounded-full items-center justify-center shadow-sm"
                                                        >
                                                            <FontAwesome name="shopping-cart" size={16} color="#000" />
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            </View>

                                            <Text className="text-sm font-medium text-black mb-1" numberOfLines={2}>
                                                {product.title}
                                            </Text>
                                            <Text className="text-lg font-bold text-black">{product.price}</Text>
                                        </View>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>

                        {/* Suggested Searches */}
                        <View className="mb-6">
                            <View className="mb-4">
                                <Text className="text-lg font-bold text-black">Suggested</Text>
                            </View>
                            <FlatList
                                data={recentSearches}
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                keyExtractor={(item, index) => index.toString()}
                                renderItem={({ item: search, index }) => (
                                    <TouchableOpacity
                                        className="bg-gray-100 rounded-full px-4 py-2 mr-3"
                                        onPress={() => handleSearch(search)}
                                    >
                                        <Text className="text-gray-700 font-medium">{search}</Text>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>

                        {/* Brand Logos */}
                        <View className="mb-6">
                            <FlatList
                                data={['KÉRASTASE PARIS', 'LANCÔME PARIS', 'MAYBELLINE NEW YORK', 'RIMMEL LONDON']}
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                keyExtractor={(item, index) => index.toString()}
                                renderItem={({ item: brand, index }) => (
                                    <View className="mr-6">
                                        <Text className="text-sm font-bold text-gray-800">{brand}</Text>
                                    </View>
                                )}
                            />
                        </View>

                        {/* Top Categories */}
                        <View className="mb-8">
                            <View className="flex-row items-center justify-between mb-4">
                                <Text className="text-lg font-bold text-black">Top Categories</Text>
                                <TouchableOpacity>
                                    <FontAwesome name="chevron-down" size={16} color="#9CA3AF" />
                                </TouchableOpacity>
                            </View>

                            <FlatList
                                data={categories}
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                keyExtractor={(item) => item.id}
                                renderItem={({ item: category }) => (
                                    <TouchableOpacity
                                        className="mr-4"
                                        onPress={() => router.push(`/collection/${category.handle}` as any)}
                                    >
                                        <View className="w-32 h-32 rounded-2xl overflow-hidden">
                                            <Image
                                                source={{ uri: category.image || 'https://via.placeholder.com/200' }}
                                                className="w-full h-full"
                                                resizeMode="cover"
                                            />
                                            <View className="absolute inset-0 bg-black bg-opacity-30 items-center justify-center">
                                                <Text className="text-white font-semibold text-center">{category.title}</Text>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>
                    </ScrollView>
                ) : (
                    /* Search Results */
                    <View>
                        <Text className="text-lg font-bold text-black mb-4">
                            Search Results for "{searchQuery}"
                        </Text>

                        {loading ? (
                            <View className="items-center py-12">
                                <Text className="text-lg font-medium text-gray-500">Searching...</Text>
                            </View>
                        ) : searchResults.length > 0 ? (
                            <FlatList
                                data={searchResults}
                                keyExtractor={(item) => item.id}
                                renderItem={({ item }) => (
                                    <TouchableOpacity
                                        className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4"
                                        onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: item.id } })}
                                    >
                                        <View className="flex-row">
                                            <Image
                                                source={{ uri: item.image }}
                                                className="w-20 h-20 rounded-xl mr-4"
                                                resizeMode="cover"
                                            />
                                            <View className="flex-1">
                                                <Text className="text-base font-medium text-black mb-1" numberOfLines={2}>
                                                    {item.title}
                                                </Text>
                                                <Text className="text-lg font-bold text-black mb-2">{item.price}</Text>
                                                <View className="flex-row items-center">
                                                    <TouchableOpacity
                                                        onPress={(e) => {
                                                            e.stopPropagation();
                                                            handleWishlist(item);
                                                        }}
                                                        className="w-8 h-8 bg-gray-100 rounded-full items-center justify-center mr-3"
                                                    >
                                                        <FontAwesome
                                                            name={isInWishlist(item.id) ? "heart" : "heart-o"}
                                                            size={16}
                                                            color="#EF4444"
                                                        />
                                                    </TouchableOpacity>
                                                    {!item.availableForSale ? (
                                                        <View className="bg-gray-500 rounded-full px-4 py-2">
                                                            <Text className="text-white text-sm font-medium">Out of Stock</Text>
                                                        </View>
                                                    ) : (
                                                        <TouchableOpacity
                                                            onPress={(e) => {
                                                                e.stopPropagation();
                                                                handleAddToCart(item);
                                                            }}
                                                            className="bg-black rounded-full px-4 py-2 flex-row items-center"
                                                        >
                                                            <FontAwesome name="shopping-cart" size={12} color="white" />
                                                            <Text className="text-white text-sm font-medium ml-1">ADD TO CART</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                )}
                                showsVerticalScrollIndicator={false}
                            />
                        ) : (
                            <View className="items-center py-12">
                                <FontAwesome name="search" size={48} color="#D1D5DB" />
                                <Text className="text-lg font-medium text-gray-500 mt-4">No results found</Text>
                                <Text className="text-gray-400 text-center mt-2">
                                    Try searching for something else
                                </Text>
                            </View>
                        )}
                    </View>
                )}
            </View>
        </View>
    );
}