import { View, Text, ScrollView, Image, TouchableOpacity, ActivityIndicator, Dimensions, Alert } from 'react-native';
import { useRouter, useLocalSearchParams, useSegments, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { fetchProductById, fetchProducts } from '../../api/shopify';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { addRecentlyViewed } from '../../hooks/useRecentlyViewed';
import { FontAwesome } from '@expo/vector-icons';
import { logger } from '@/utils/logger';

export default function ProductDetailsScreen() {
    const router = useRouter();
    const segments = useSegments();
    const pathname = usePathname();
    const { id, from, returnTo } = useLocalSearchParams();
    const { addToCart } = useCart();
    const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

    const [product, setProduct] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [related, setRelated] = useState<any[]>([]);
    const [quantity, setQuantity] = useState(1);
    const [showFullDesc, setShowFullDesc] = useState(false);
    const [selectedVariant, setSelectedVariant] = useState(0);


    useEffect(() => {
        if (id) {
            fetchProductById(id as string)
                .then((res) => {
                    // Handle both backend response format and direct Shopify response format
                    const fetchedProduct = res.data?.product || res.product;

                    if (!fetchedProduct) {
                        logger.error('No product found in response:', res);
                        setProduct(null);
                        return;
                    }

                    setProduct(fetchedProduct);

                    // Add to recently viewed
                    addRecentlyViewed(fetchedProduct);
                })
                .catch((err) => {
                    logger.error('Error fetching product:', err);
                    setProduct(null);
                })
                .finally(() => {
                    setLoading(false);
                });
        }
    }, [id]);

    useEffect(() => {
        if (product) {
            fetchProducts()
                .then((res) => {
                    const all = res.data?.products?.edges?.map((edge: any) => edge.node) ||
                        res.products?.edges?.map((edge: any) => edge.node) || [];

                    // Get keywords from product title
                    const keywords = product.title.toLowerCase().split(' ').slice(0, 3);

                    // Filter products that share keywords
                    const filtered = all.filter((item: any) => {
                        if (item.id === product.id) return false;
                        const itemTitle = item.title.toLowerCase();
                        return keywords.some(keyword =>
                            keyword.length > 2 && itemTitle.includes(keyword)
                        );
                    });

                    let finalList = filtered.slice(0, 10);

                    // If we don't have enough related products, add some random ones
                    if (finalList.length < 10) {
                        const randomProducts = all
                            .filter((item: any) => item.id !== product.id && !filtered.includes(item))
                            .slice(0, 10 - finalList.length);
                        finalList = [...finalList, ...randomProducts];
                    }

                    setRelated(finalList.slice(0, 10));
                })
                .catch((err) => {
                    logger.error('Related products error:', err);
                });
        }
    }, [product]);

    if (loading) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#000" />
            </View>
        );
    }

    if (!product) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <Text>No Product Found</Text>
            </View>
        );
    }

    const image = product.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/300';
    const primaryVariant = product.variants?.edges?.[0]?.node;
    const price = parseFloat(primaryVariant?.price?.amount || '0.00');
    const currency = primaryVariant?.price?.currencyCode || 'USD';
    const variantId = primaryVariant?.id ?? null;

    const variants = product.variants?.edges || [];
    const productTags = product.tags || [];

    const variantOptions = [
        ...productTags.slice(0, 3).map((tag: string) => ({ name: tag, type: 'tag' })),
        ...variants.slice(0, 2).map((variant: any) => ({ name: variant.node.title, type: 'variant' }))
    ];

    return (
        <View style={{ flex: 1, backgroundColor: '#f5f5f5' }}>

            {/* Main Content Card */}
            <View style={{
                flex: 1,
                backgroundColor: 'white',
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                marginTop: 50,
                paddingTop: 20
            }}>
                <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                    {/* Header with heart icon left and X close right */}
                    <View style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingHorizontal: 20,
                        marginBottom: 20
                    }}>
                        <TouchableOpacity
                            onPress={async () => {
                                try {
                                    if (isInWishlist(product.id)) {
                                        await removeFromWishlist(product.id);
                                        Alert.alert('Success', 'Removed from Wishlist');
                                    } else {
                                        await addToWishlist({
                                            productGid: product.id,
                                            title: product.title,
                                            price: `$${price.toFixed(2)}`,
                                            imageUrl: image,
                                            availableForSale: product.availableForSale
                                        });
                                        Alert.alert('Success', 'Added to Wishlist');
                                    }
                                } catch (error: any) {
                                    if (error?.message === 'auth_required') {
                                        Alert.alert('Login Required', 'Please sign in to use wishlist');
                                        router.push('/login');
                                        return;
                                    }
                                    logger.error('Wishlist error:', error);
                                    Alert.alert('Error', 'Failed to update wishlist');
                                }
                            }}
                            style={{
                                padding: 15,
                                borderRadius: 25,
                                backgroundColor: 'rgba(255, 255, 255, 0.9)'
                            }}
                            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                            activeOpacity={0.7}
                        >
                            <FontAwesome
                                name={isInWishlist(product.id) ? "heart" : "heart-o"}
                                size={24}
                                color={isInWishlist(product.id) ? "#ef4444" : "#666"}
                            />
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => {
                                // Try to use returnTo parameter first (exact previous route)
                                const returnToParam = Array.isArray(returnTo) ? returnTo[0] : returnTo;

                                if (returnToParam) {
                                    // Navigate to the exact previous route
                                    router.push(returnToParam as any);
                                } else {
                                    // Fallback: try router.back()
                                    if (router.canGoBack()) {
                                        router.back();
                                    } else {
                                        // Last resort: use 'from' parameter
                                        const fromParam = Array.isArray(from) ? from[0] : from;

                                        if (fromParam === 'collection') {
                                            router.push('/(tabs)/categories');
                                        } else if (fromParam === 'search') {
                                            router.push('/search');
                                        } else if (fromParam === 'wishlist') {
                                            router.push('/(tabs)/wishlist');
                                        } else if (fromParam === 'home') {
                                            router.push('/(tabs)/');
                                        } else if (fromParam === 'product-list') {
                                            router.push('/(tabs)/categories');
                                        } else {
                                            router.push('/(tabs)/');
                                        }
                                    }
                                }
                            }}
                            style={{
                                padding: 15,
                                borderRadius: 25,
                                backgroundColor: 'rgba(255, 255, 255, 0.9)'
                            }}
                            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                            activeOpacity={0.7}
                        >
                            <FontAwesome name="times" size={24} color="#666" />
                        </TouchableOpacity>
                    </View>

                    {/* Product Image */}
                    <View style={{ alignItems: 'center', marginBottom: 20 }}>
                        <Image
                            source={{ uri: image }}
                            style={{ width: 250, height: 250, borderRadius: 15 }}
                            resizeMode="cover"
                        />
                    </View>

                    {/* Product Info */}
                    <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
                        <Text style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 8, color: '#000' }}>
                            {product.title}
                        </Text>

                        <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#000', marginBottom: 12 }}>
                            ${price.toFixed(2)} {currency}
                        </Text>

                        {/* Description */}
                        {product.description && (
                            <View style={{ marginBottom: 16 }}>
                                <Text style={{ fontSize: 14, color: '#666', lineHeight: 20 }}>
                                    {showFullDesc ? product.description : product.description.substring(0, 150)}
                                    {product.description.length > 150 && !showFullDesc && '...'}
                                </Text>
                                {product.description.length > 150 && (
                                    <TouchableOpacity onPress={() => setShowFullDesc(!showFullDesc)}>
                                        <Text style={{ color: '#007AFF', marginTop: 4 }}>
                                            {showFullDesc ? 'Show Less' : 'Show More'}
                                        </Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}

                        {/* Variant Options */}
                        {variantOptions.length > 0 && (
                            <View style={{ marginBottom: 16 }}>
                                <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#000' }}>
                                    Options
                                </Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                    {variantOptions.map((option, index) => (
                                        <TouchableOpacity
                                            key={index}
                                            onPress={() => setSelectedVariant(index)}
                                            style={{
                                                paddingHorizontal: 16,
                                                paddingVertical: 8,
                                                borderRadius: 20,
                                                backgroundColor: selectedVariant === index ? '#000' : '#f0f0f0',
                                                marginRight: 8
                                            }}
                                        >
                                            <Text style={{
                                                color: selectedVariant === index ? 'white' : '#000',
                                                fontSize: 14,
                                                fontWeight: '500'
                                            }}>
                                                {option.name}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>
                        )}
                    </View>

                    {/* Related Products */}
                    {related.length > 0 && (
                        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
                            <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 16, color: '#000' }}>
                                Our Picks for You
                            </Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                {related.slice(0, 10).map((item, index) => {
                                    const itemPrice = item.variants?.edges?.[0]?.node?.price?.amount || '0.00';
                                    const img = item.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/150';

                                    return (
                                        <TouchableOpacity
                                            key={item.id}
                                            onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: item.id, from: 'product-details', returnTo: pathname } })}
                                            style={{ marginRight: 12, width: 150 }}
                                        >
                                            <View style={{ backgroundColor: 'white', borderRadius: 12, padding: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 }}>
                                                <View style={{ position: 'relative', marginBottom: 8 }}>
                                                    <Image
                                                        source={{ uri: img }}
                                                        style={{ width: '100%', height: 120, borderRadius: 8 }}
                                                        resizeMode="cover"
                                                    />
                                                    <TouchableOpacity
                                                        onPress={async () => {
                                                            try {
                                                                if (isInWishlist(item.id)) {
                                                                    await removeFromWishlist(item.id);
                                                                    Alert.alert('Success', 'Removed from Wishlist');
                                                                } else {
                                                                    await addToWishlist({
                                                                        productGid: item.id,
                                                                        title: item.title,
                                                                        price: `$${parseFloat(itemPrice).toFixed(2)}`,
                                                                        imageUrl: img,
                                                                    });
                                                                    Alert.alert('Success', 'Added to Wishlist');
                                                                }
                                                            } catch (error: any) {
                                                                if (error?.message === 'auth_required') {
                                                                    Alert.alert('Login Required', 'Please sign in to use wishlist');
                                                                    router.push('/login');
                                                                    return;
                                                                }
                                                                logger.error('Wishlist error:', error);
                                                                Alert.alert('Error', 'Failed to update wishlist');
                                                            }
                                                        }}
                                                        style={{
                                                            position: 'absolute',
                                                            top: 5,
                                                            left: 5,
                                                            backgroundColor: 'white',
                                                            borderRadius: 15,
                                                            width: 30,
                                                            height: 30,
                                                            justifyContent: 'center',
                                                            alignItems: 'center'
                                                        }}
                                                    >
                                                        <FontAwesome
                                                            name={isInWishlist(item.id) ? "heart" : "heart-o"}
                                                            size={14}
                                                            color="#ef4444"
                                                        />
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        onPress={() => {
                                                            const relatedVariant =
                                                                item.variants?.edges?.[0]?.node;
                                                            const relatedVariantId =
                                                                relatedVariant?.id ?? item.variantId ?? null;

                                                            if (!relatedVariantId) {
                                                                Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                                                                return;
                                                            }

                                                            addToCart({
                                                                id: item.id,
                                                                title: item.title,
                                                                price: `$${parseFloat(itemPrice).toFixed(2)}`,
                                                                imageUrl: img,
                                                                quantity: 1,
                                                                variantId: relatedVariantId,
                                                            });
                                                            Alert.alert('Success', 'Item added to cart');
                                                        }}
                                                        style={{
                                                            position: 'absolute',
                                                            top: 5,
                                                            right: 5,
                                                            backgroundColor: 'white',
                                                            borderRadius: 15,
                                                            width: 30,
                                                            height: 30,
                                                            justifyContent: 'center',
                                                            alignItems: 'center'
                                                        }}
                                                    >
                                                        <FontAwesome name="shopping-cart" size={14} color="#000" />
                                                    </TouchableOpacity>
                                                </View>
                                                <Text style={{ fontSize: 12, fontWeight: '500', color: '#000', marginBottom: 4 }} numberOfLines={2}>
                                                    {item.title}
                                                </Text>
                                                <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#000' }}>
                                                    ${parseFloat(itemPrice).toFixed(2)}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>
                    )}
                </ScrollView>

                {/* Add to Cart Button */}
                <View style={{ padding: 20, backgroundColor: 'white', borderTopWidth: 1, borderTopColor: '#f0f0f0' }}>
                    <TouchableOpacity
                        onPress={() => {
                            if (!variantId) {
                                Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                                return;
                            }
                            addToCart({
                                id: product.id,
                                title: product.title,
                                price: `$${price.toFixed(2)}`,
                                imageUrl: image,
                                quantity: quantity,
                                variantId,
                            });
                            Alert.alert('Success', 'Item added to cart');
                        }}
                        style={{
                            backgroundColor: '#000',
                            paddingVertical: 16,
                            borderRadius: 12,
                            alignItems: 'center'
                        }}
                    >
                        <Text style={{ color: 'white', fontSize: 16, fontWeight: 'bold' }}>
                            Add to Cart - ${(price * quantity).toFixed(2)}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}